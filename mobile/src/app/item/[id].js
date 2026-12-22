// One garment. View only: useItemViewModel validates the id (deep links
// included), loads with the offline cache, and runs every action.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Alert } from '../../lib/alert';
import { GuidedCamera } from '../../components/GuidedCamera';
import { PhotoReview } from '../../components/PhotoReview';
import { usePrompt } from '../../components/PromptModal';
import { QueuedTag, StateBanner } from '../../components/status';
import { Button, Chip, Skeleton, StatusBadge } from '../../components/ui';
import { WEB_URL } from '../../lib/config';
import { cordobas, dayLabel, discounted, localDayOf, offerEndDay, percent } from '../../lib/money';
import { CHANNEL_LABELS, colors, SALE_CHANNELS, type } from '../../lib/theme';
import { useItemViewModel } from '../../viewmodels/useItemViewModel';
import { usePurchasesViewModel } from '../../viewmodels/usePurchasesViewModel';

const DISCOUNTS = [10, 20, 30, 50];
const DURATIONS = [
  { days: null, label: 'Sin fecha' },
  { days: 3, label: '3 días' },
  { days: 7, label: '1 semana' },
  { days: 14, label: '2 semanas' },
];

export default function ItemScreen() {
  const { id, created } = useLocalSearchParams();
  const router = useRouter();
  const vm = useItemViewModel(typeof id === 'string' ? id : '');
  const { width, height } = useWindowDimensions();
  const prompt = usePrompt();
  const { purchases } = usePurchasesViewModel();
  const [offerDays, setOfferDays] = useState(7); // transient choice on this screen
  const [camera, setCamera] = useState(false);
  const [shown, setShown] = useState(0); // photo on display
  const [review, setReview] = useState(null); // index in the full-screen review
  const [retake, setRetake] = useState(null); // photo being shot again
  const item = vm.item;

  if (!vm.valid) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>Este enlace no corresponde a ninguna prenda.</Text>
        <Button title="Ir al inventario" onPress={() => router.replace('/inventory')} variant="secondary" />
      </View>
    );
  }
  if (!item) {
    return (
      <View style={{ flex: 1 }}>
        <StateBanner state={vm} onRetry={vm.reload} />
        {vm.status !== 'error' && vm.status !== 'offline' && (
          <View style={{ padding: 16, gap: 12 }}>
            <Skeleton style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: 16 }} />
            <Skeleton style={{ height: 28, width: '70%' }} />
            <Skeleton style={{ height: 18, width: '40%' }} />
          </View>
        )}
      </View>
    );
  }

  const busy = vm.busy;
  const ig = item.instagram;
  const onInstagram = ig.status === 'published' || ig.status === 'manual';
  const photoStyle = width > height ? { width: Math.min(height * 0.7, 360), alignSelf: 'center' } : null;

  // Wraps an action: errors become an alert, queued actions say so.
  async function act(fn) {
    try {
      const r = await fn();
      if (r?.queued) Alert.alert('Guardado sin conexión', 'Se enviará solo cuando vuelva la señal.');
      return r;
    } catch (e) {
      Alert.alert('No se pudo completar', e.message);
      vm.reload();
      return null;
    }
  }

  function chooseChannel() {
    Alert.alert(`¿Dónde se vendió ${item.ref}?`, 'La prenda dejará de aparecer como disponible en la web.', [
      ...SALE_CHANNELS.map((c) => ({
        text: c.label,
        onPress: async () => {
          // Haggling: confirm what the customer actually paid.
          const paid = await prompt.ask({ title: '¿Cuánto pagó?', message: `Precio publicado: ${item.priceLabel}`, initial: item.priceCordobas, confirm: 'Vendida' });
          if (paid !== null) act(() => vm.sell(c.key, paid));
        },
      })),
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  async function editPrice() {
    if (item.status !== 'available') return;
    const price = await prompt.ask({ title: 'Cambiar precio', message: offer ? `La oferta (${cordobas(offer.priceCordobas)}) se mantiene.` : null, initial: item.listPriceCordobas });
    if (price !== null) act(() => vm.updatePrice(price));
  }

  // ---- money
  const offer = item.offerSettings?.active ? item.offerSettings : null;
  const unitCost = item.costCordobas;
  const salePrice = item.status === 'sold' ? (item.soldPriceCordobas ?? item.listPriceCordobas) : item.priceCordobas;
  const margin = unitCost !== null && unitCost !== undefined ? salePrice - unitCost : null;

  async function editCost() {
    const value = await prompt.ask({ title: 'Costo de esta prenda', message: 'Lo que te costó a vos. Si viene de una paca, podés dejarlo vacío y elegir la paca.', initial: unitCost ?? '', min: 0 });
    if (value !== null) act(() => vm.setFinance({ costCordobas: value }));
  }

  function chooseBale() {
    const options = (purchases || []).slice(0, 6).map((p) => ({
      text: p.name,
      onPress: () => act(() => vm.setFinance({ purchaseId: p.id, purchaseName: p.name }, `Paca de ${item.ref}`)),
    }));
    Alert.alert('¿De qué paca es?', 'El costo de la paca se reparte entre sus prendas.', [
      ...options,
      { text: 'Ninguna', onPress: () => act(() => vm.setFinance({ purchaseId: null }, `Paca de ${item.ref}`)) },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  async function editFinalPrice() {
    const value = await prompt.ask({ title: 'Precio final', message: 'Lo que pagó el cliente.', initial: salePrice });
    if (value !== null) act(() => vm.setFinance({ soldPriceCordobas: value }, `Precio final de ${item.ref}`));
  }

  function applyDiscount(pct) {
    const price = discounted(item.listPriceCordobas, pct);
    const endsOn = offerEndDay(offerDays);
    Alert.alert(`Oferta −${pct}%`, `${cordobas(item.listPriceCordobas)} → ${cordobas(price)}${endsOn ? `, hasta el ${dayLabel(endsOn)}` : ', sin fecha de fin'}. La web la muestra con el lazo rojo.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Poner en oferta', onPress: () => act(() => vm.setOffer({ percentOff: pct, ...(endsOn ? { endsOn } : {}) })) },
    ]);
  }

  async function customOffer() {
    const price = await prompt.ask({ title: 'Precio de oferta', message: `Tiene que ser menor que ${cordobas(item.listPriceCordobas)}.`, initial: '' });
    if (price === null) return;
    if (price >= item.listPriceCordobas) return Alert.alert('Revisá el precio', `La oferta tiene que ser menor que ${cordobas(item.listPriceCordobas)}.`);
    const endsOn = offerEndDay(offerDays);
    act(() => vm.setOffer({ priceCordobas: price, ...(endsOn ? { endsOn } : {}) }));
  }

  function remove() {
    Alert.alert('¿Eliminar prenda?', 'Se quita de la web y del inventario. El post de Instagram no se borra.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          if (await act(vm.remove)) router.back();
        },
      },
    ]);
  }

  // ---- photos
  const current = vm.photos[Math.min(shown, vm.photos.length - 1)] || vm.photos[0];
  async function addFromLibrary() {
    try {
      const r = await vm.addFromLibrary();
      if (r === 'denied') Alert.alert('Permiso necesario', 'Activá el acceso a Fotos en Ajustes.');
    } catch (e) {
      Alert.alert('No se pudo subir', e.message);
    }
  }
  function addPhoto() {
    if (!vm.online) return Alert.alert('Sin conexión', 'Necesitás conexión para agregar fotos a una prenda ya publicada.');
    Alert.alert('Agregar foto', `Podés agregar ${vm.roomForPhotos} más.`, [
      { text: 'Cámara guiada', onPress: () => setCamera(true) },
      { text: 'Galería', onPress: addFromLibrary },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  async function assistedShare() {
    try {
      await vm.shareToInstagram();
    } catch (e) {
      Alert.alert('No se pudo abrir Compartir', e.message);
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.content, { maxWidth: 720, width: '100%', alignSelf: 'center' }]}>
      <Stack.Screen options={{ title: item.ref }} />
      <StateBanner state={vm} onRetry={vm.reload} />
      {item.queued && <QueuedTag />}

      {created === '1' && (
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>¡Publicada! {item.ref} ya está en la web.</Text>
          <Text style={styles.bannerText}>
            {ig.status === 'published'
              ? 'También se publicó en Instagram.'
              : ig.status === 'failed'
                ? 'La web está lista, pero Instagram falló. Podés reintentar abajo.'
                : 'Ahora compartila en Instagram: el texto ya está listo.'}
          </Text>
        </View>
      )}

      <Pressable onPress={() => setReview(Math.max(vm.photos.indexOf(current), 0))} accessibilityHint="Abre todas las fotos">
        <Image source={{ uri: current?.large || item.photo.large }} style={[styles.photo, photoStyle]} />
        {vm.busy === 'photos' && <View style={styles.photoBusy}><Text style={styles.photoBusyText}>Subiendo…</Text></View>}
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {vm.photos.map((p, i) => (
          <Pressable
            key={p.id || 'cover'}
            onPress={() => setShown(i)}
            onLongPress={() => setReview(i)}
            accessibilityLabel={`${i === 0 ? 'Portada' : `Foto ${i + 1}`}${p.labelText ? `, ${p.labelText}` : ''}. Mantené presionado para opciones`}
          >
            <Image source={{ uri: p.card }} style={[styles.thumb, p === current && styles.thumbOn]} />
          </Pressable>
        ))}
        {vm.roomForPhotos > 0 && item.status !== 'sold' && (
          <Pressable style={styles.addThumb} onPress={addPhoto} accessibilityRole="button" accessibilityLabel="Agregar foto">
            <Ionicons name="add" size={26} color={colors.ink} />
          </Pressable>
        )}
      </ScrollView>
      <Text style={styles.help}>Tocá la foto grande para verlas todas, elegir portada, repetir o quitar.</Text>
      <GuidedCamera
        visible={camera}
        max={vm.roomForPhotos}
        startWith={Math.min(vm.photos.length, 3)}
        onClose={() => setCamera(false)}
        onDone={(shots) => {
          setCamera(false);
          act(() => vm.addShots(shots));
        }}
      />
      <PhotoReview
        visible={review !== null}
        start={review ?? 0}
        title={item.ref}
        busy={vm.busy === 'photos'}
        canRemove={vm.online}
        photos={vm.photos.map((p, i) => ({ key: String(p.id ?? `cover-${i}`), uri: p.large, label: p.label }))}
        onClose={() => setReview(null)}
        onMakeCover={(i) => {
          const p = vm.photos[i];
          if (!vm.online) return Alert.alert('Sin conexión', 'Necesitás conexión para cambiar la portada.');
          if (p?.id) act(() => vm.makeCover(p.id)).then(() => setShown(0));
        }}
        onRetake={
          vm.photos.every((p) => p.id)
            ? (i) => {
                if (!vm.online) return Alert.alert('Sin conexión', 'Necesitás conexión para cambiar las fotos.');
                setReview(null);
                setTimeout(() => setRetake(i), 350);
              }
            : undefined
        }
        onRemove={(i) => {
          const p = vm.photos[i];
          if (p?.id) act(() => vm.removePhoto(p.id)).then(() => setShown(0));
        }}
      />
      <GuidedCamera
        visible={retake !== null}
        retake={retake !== null ? vm.photos[retake]?.label || (retake === 0 ? 'frente' : 'detalle') : null}
        onClose={() => {
          const i = retake;
          setRetake(null);
          setTimeout(() => setReview(i), 350);
        }}
        onDone={(shots) => {
          const i = retake;
          const old = vm.photos[i];
          setRetake(null);
          if (shots[0] && old) act(() => vm.replacePhoto(old, shots[0], i === 0)).then(() => setTimeout(() => setReview(i), 350));
        }}
      />

      <View style={styles.header}>
        <StatusBadge status={item.status} />
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.meta}>
          Talla {item.size}
          {item.color ? ` · ${item.color}` : ''} · {item.categoryLabel}
        </Text>
        <Text style={styles.price} onPress={editPrice} accessibilityRole={item.status === 'available' ? 'button' : undefined} accessibilityHint="Cambiar precio">
          {offer && <Text style={styles.was}>{cordobas(item.listPriceCordobas)}  </Text>}
          <Text style={offer && styles.offerPrice}>{item.priceLabel}</Text>
          {item.status === 'available' ? '  ✎' : ''}
        </Text>
        {offer && (
          <Text style={styles.offerLine}>
            En oferta −{Math.round((1 - offer.priceCordobas / item.listPriceCordobas) * 100)}%{offer.endsAt ? ` hasta el ${dayLabel(localDayOf(offer.endsAt))}` : ''}
          </Text>
        )}
        {item.status !== 'sold' && !item.queued && vm.conditions.length > 0 && (
          <View style={[styles.chips, { marginTop: 8 }]}>
            {vm.conditions.map((c) => (
              <Chip key={c.key} label={c.label} selected={item.condition === c.key} onPress={() => act(() => vm.setCondition(item.condition === c.key ? '' : c.key))} />
            ))}
          </View>
        )}
        {item.status === 'sold' && item.conditionLabel && <Text style={styles.meta}>Estado: {item.conditionLabel}</Text>}
        {item.status === 'sold' && item.saleChannel && (
          <Text style={styles.meta}>Vendida por: {CHANNEL_LABELS[item.saleChannel]}</Text>
        )}
      </View>

      {/* Money: cost, bale, final price. Owner-only, never on the website. */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Dinero</Text>
        <MoneyRow label="Costo" value={unitCost !== null && unitCost !== undefined ? cordobas(unitCost) : item.purchase ? 'De la paca' : 'Sin costo'} onPress={editCost} warn={unitCost == null && !item.purchase} />
        <MoneyRow label="Paca" value={item.purchase ? item.purchase.name : 'Ninguna'} onPress={chooseBale} />
        {item.status === 'sold' && <MoneyRow label="Precio final" value={cordobas(salePrice)} onPress={editFinalPrice} />}
        {margin !== null && (
          <Text style={[styles.margin, { color: margin >= 0 ? colors.available : colors.danger }]}>
            {item.status === 'sold' ? 'Te dejó' : 'Te deja'} {cordobas(margin)} ({percent(Math.round((margin / salePrice) * 1000) / 10)})
          </Text>
        )}
        {item.purchase && (
          <Button title="Ver la paca" variant="secondary" onPress={() => router.push(`/purchase/${item.purchase.id}`)} />
        )}
      </View>

      {/* Offer */}
      {item.status === 'available' && !item.queued && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Oferta</Text>
          {offer ? (
            <>
              <Text style={styles.meta}>
                Precio de oferta {cordobas(offer.priceCordobas)} (antes {cordobas(item.listPriceCordobas)}).
              </Text>
              <Button title="Quitar oferta" variant="secondary" loading={busy === 'offer'} onPress={() => act(vm.clearOffer)} />
            </>
          ) : (
            <>
              <Text style={styles.help}>Duración</Text>
              <View style={styles.chips}>
                {DURATIONS.map((d) => (
                  <Chip key={d.label} label={d.label} selected={offerDays === d.days} onPress={() => setOfferDays(d.days)} />
                ))}
              </View>
              <Text style={styles.help}>Descuento</Text>
              <View style={styles.chips}>
                {DISCOUNTS.map((p) => (
                  <Chip key={p} label={`−${p}% · ${cordobas(discounted(item.listPriceCordobas, p))}`} onPress={() => applyDiscount(p)} />
                ))}
                <Chip label="Otro precio" onPress={customOffer} />
              </View>
            </>
          )}
        </View>
      )}

      {/* Instagram */}
      {item.status !== 'sold' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Instagram</Text>

          {ig.status === 'published' && <Text style={styles.ok}>Publicada en Instagram ✓</Text>}
          {ig.status === 'manual' && <Text style={styles.ok}>Marcada como compartida en Instagram ✓</Text>}
          {ig.status === 'publishing' && <Text style={styles.meta}>Publicando en Instagram…</Text>}
          {ig.status === 'failed' && (
            <View style={styles.failBox}>
              <Text style={styles.failTitle}>La web está bien, pero Instagram falló.</Text>
              <Text style={styles.failText}>{ig.lastError}</Text>
              <Text style={styles.failText}>Reintentar usa esta misma prenda: no se crea otra ficha ni un post repetido.</Text>
            </View>
          )}

          {ig.permalink && <Button title="Ver post en Instagram" variant="secondary" onPress={() => Linking.openURL(ig.permalink)} />}

          {!onInstagram && vm.igConfigured && vm.online && (
            <Button
              title={ig.status === 'failed' ? 'Reintentar publicación automática' : 'Publicar en Instagram automáticamente'}
              variant="instagram"
              loading={busy === 'publish'}
              onPress={() => act(vm.publishInstagram)}
            />
          )}

          {!onInstagram && (
            <>
              <Button
                title="Compartir en Instagram"
                variant={vm.igConfigured ? 'secondary' : 'instagram'}
                loading={busy === 'share'}
                onPress={assistedShare}
              />
              <Text style={styles.help}>
                {Platform.OS === 'web'
                  ? `El texto se copia solo y van ${vm.photos.length > 1 ? `las ${vm.photos.length} fotos (carrusel)` : 'la foto'}. En la hoja de compartir elegí Instagram → Feed y pegá el texto en la descripción.`
                  : 'El texto se copia solo. En la hoja de compartir elegí Instagram → Feed y pegá el texto en la descripción.'}
              </Text>
              {vm.shared && (
                <Button
                  title="Ya lo publiqué en Instagram"
                  variant="secondary"
                  loading={busy === 'manual'}
                  onPress={() => act(vm.markSharedManually)}
                />
              )}
            </>
          )}

          <Button
            title="Copiar texto del post"
            variant="secondary"
            onPress={async () => {
              await vm.copyCaption();
              Alert.alert('Texto copiado', item.caption);
            }}
          />
        </View>
      )}

      {/* Sale */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Venta</Text>
        {item.status === 'available' && !item.queued && (
          <>
            <Button title="Marcar como vendida" variant="accent" loading={busy === 'sell'} onPress={chooseChannel} />
            <Text style={styles.help}>Usalo cuando vendas por Instagram, WhatsApp o en persona.</Text>
          </>
        )}
        {item.status === 'reserved' && (
          <>
            <Text style={styles.meta}>Un cliente la apartó desde la web.</Text>
            <Button title="Ver pedido en Pedidos" onPress={() => router.navigate('/orders')} />
          </>
        )}
        {item.status === 'sold' && item.saleChannel !== 'web' && (
          <Button
            title="Volver a poner disponible"
            variant="secondary"
            loading={busy === 'available'}
            onPress={() => act(vm.markAvailable)}
          />
        )}
        <Button title="Ver en la web" variant="secondary" onPress={() => Linking.openURL(`${WEB_URL}/p/${item.ref}`)} />
      </View>

      {item.status !== 'reserved' && (
        <Button title="Eliminar prenda" variant="danger" loading={busy === 'delete'} onPress={remove} disabled={!vm.online} style={{ marginTop: 8 }} />
      )}
      {prompt.element}
    </ScrollView>
  );
}

function MoneyRow({ label, value, onPress, warn }) {
  return (
    <Pressable style={styles.moneyRow} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Cambiar`}>
      <Text style={styles.moneyLabel}>{label}</Text>
      <Text style={[styles.moneyValue, warn && { color: colors.reserved }]}>{value}  ›</Text>
    </Pressable>
  );
}


const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 14 },
  was: { color: colors.muted, textDecorationLine: 'line-through', fontWeight: '400' },
  offerPrice: { color: colors.danger },
  offerLine: { color: colors.danger, fontWeight: '600' },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  moneyLabel: { color: colors.ink, fontSize: 16 },
  moneyValue: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  margin: { fontWeight: '700', fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  error: { color: colors.danger, textAlign: 'center' },
  banner: { backgroundColor: '#e3f1e8', borderRadius: 14, padding: 14, gap: 4 },
  bannerTitle: { fontWeight: '700', color: colors.available, fontSize: 16 },
  bannerText: { color: colors.ink },
  photo: { width: '100%', aspectRatio: 4 / 5, borderRadius: 16, backgroundColor: colors.paper2 },
  photoBusy: { position: 'absolute', bottom: 12, right: 12, backgroundColor: 'rgba(30,28,26,0.75)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  photoBusyText: { color: colors.paper, fontWeight: '600' },
  strip: { gap: 8 },
  thumb: { width: 56, height: 70, borderRadius: 8, backgroundColor: colors.paper2, opacity: 0.7 },
  thumbOn: { opacity: 1, borderWidth: 2, borderColor: colors.ink },
  addThumb: { width: 56, height: 70, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  header: { gap: 4 },
  title: { ...type.display, marginTop: 6 },
  meta: { color: colors.muted },
  price: { fontSize: 22, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  section: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    gap: 10,
  },
  sectionTitle: { ...type.label },
  ok: { color: colors.available, fontWeight: '600' },
  failBox: { backgroundColor: '#fdecea', borderRadius: 10, padding: 10, gap: 4 },
  failTitle: { color: colors.danger, fontWeight: '700' },
  failText: { color: colors.ink, fontSize: 13 },
  help: { color: colors.muted, fontSize: 13 },
});
