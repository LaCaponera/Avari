import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, StatusBadge } from '../../components/ui';
import { api } from '../../lib/api';
import { WEB_URL } from '../../lib/config';
import { copyCaption, shareToInstagram } from '../../lib/instagramShare';
import { useSummary } from '../../lib/summary';
import { CHANNEL_LABELS, colors, SALE_CHANNELS } from '../../lib/theme';

export default function ItemScreen() {
  const { id, created } = useLocalSearchParams();
  const router = useRouter();
  const { summary, refresh: refreshSummary } = useSummary();
  const igConfigured = Boolean(summary?.instagramConfigured);

  const [item, setItem] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // name of the running action
  const [shared, setShared] = useState(false);

  const load = useCallback(async () => {
    try {
      setItem((await api.item(id)).item);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function run(name, fn) {
    setBusy(name);
    try {
      const result = await fn();
      if (result?.item) setItem(result.item);
      refreshSummary();
      return result;
    } catch (e) {
      Alert.alert('No se pudo completar', e.message);
      load();
    } finally {
      setBusy(null);
    }
  }

  if (error && !item) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
        <Button title="Reintentar" onPress={load} variant="secondary" />
      </View>
    );
  }
  if (!item) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  const ig = item.instagram;
  const onInstagram = ig.status === 'published' || ig.status === 'manual';

  function chooseChannel() {
    Alert.alert(
      `¿Dónde se vendió ${item.ref}?`,
      'La prenda dejará de aparecer como disponible en la web.',
      [
        ...SALE_CHANNELS.map((c) => ({ text: c.label, onPress: () => run('sell', () => api.sell(item.id, c.key)) })),
        { text: 'Cancelar', style: 'cancel' },
      ],
    );
  }

  function editPrice() {
    if (Platform.OS !== 'ios') return;
    Alert.prompt(
      'Cambiar precio',
      `Precio actual: ${item.priceLabel}`,
      (value) => {
        const price = Number(String(value).replace(/\D/g, ''));
        if (price > 0) run('price', () => api.updateItem(item.id, { priceCordobas: price }));
      },
      'plain-text',
      String(item.priceCordobas),
      'number-pad',
    );
  }

  function remove() {
    Alert.alert('¿Eliminar prenda?', 'Se quita de la web y del inventario. El post de Instagram no se borra.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          const ok = await run('delete', () => api.deleteItem(item.id).then(() => true));
          if (ok) router.back();
        },
      },
    ]);
  }

  async function assistedShare() {
    setBusy('share');
    try {
      await shareToInstagram(item);
      setShared(true);
    } catch (e) {
      Alert.alert('No se pudo abrir Compartir', e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: item.ref }} />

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

      <Image source={{ uri: item.photo.large }} style={styles.photo} />

      <View style={styles.header}>
        <StatusBadge status={item.status} />
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.meta}>
          Talla {item.size}
          {item.color ? ` · ${item.color}` : ''} · {item.categoryLabel}
        </Text>
        <Text style={styles.price} onPress={editPrice}>
          {item.priceLabel}
          {Platform.OS === 'ios' && item.status === 'available' ? '  ✎' : ''}
        </Text>
        {item.status === 'sold' && item.saleChannel && (
          <Text style={styles.meta}>Vendida por: {CHANNEL_LABELS[item.saleChannel]}</Text>
        )}
      </View>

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

          {!onInstagram && igConfigured && (
            <Button
              title={ig.status === 'failed' ? 'Reintentar publicación automática' : 'Publicar en Instagram automáticamente'}
              variant="instagram"
              loading={busy === 'publish'}
              onPress={() => run('publish', () => api.publishInstagram(item.id))}
            />
          )}

          {!onInstagram && (
            <>
              <Button
                title="Compartir en Instagram"
                variant={igConfigured ? 'secondary' : 'instagram'}
                loading={busy === 'share'}
                onPress={assistedShare}
              />
              <Text style={styles.help}>
                El texto se copia solo. En la hoja de compartir elegí Instagram → Feed y pegá el texto en la descripción.
              </Text>
              {shared && (
                <Button
                  title="Ya lo publiqué en Instagram"
                  variant="secondary"
                  loading={busy === 'manual'}
                  onPress={() => run('manual', () => api.markSharedManually(item.id))}
                />
              )}
            </>
          )}

          <Button
            title="Copiar texto del post"
            variant="secondary"
            onPress={async () => {
              await copyCaption(item);
              Alert.alert('Texto copiado', item.caption);
            }}
          />
        </View>
      )}

      {/* Sale */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Venta</Text>
        {item.status === 'available' && (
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
            onPress={() => run('available', () => api.markAvailable(item.id))}
          />
        )}
        <Button title="Ver en la web" variant="secondary" onPress={() => Linking.openURL(`${WEB_URL}/p/${item.ref}`)} />
      </View>

      {item.status !== 'reserved' && (
        <Button title="Eliminar prenda" variant="danger" loading={busy === 'delete'} onPress={remove} style={{ marginTop: 8 }} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  error: { color: colors.danger, textAlign: 'center' },
  banner: { backgroundColor: '#e3f1e8', borderRadius: 14, padding: 14, gap: 4 },
  bannerTitle: { fontWeight: '700', color: colors.available, fontSize: 16 },
  bannerText: { color: colors.ink },
  photo: { width: '100%', aspectRatio: 4 / 5, borderRadius: 16, backgroundColor: colors.line },
  header: { gap: 4 },
  title: { fontSize: 24, fontWeight: '600', color: colors.ink, marginTop: 6 },
  meta: { color: colors.muted },
  price: { fontSize: 22, fontWeight: '700', color: colors.accent },
  section: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    gap: 10,
  },
  sectionTitle: { fontWeight: '700', fontSize: 16, color: colors.ink },
  ok: { color: colors.available, fontWeight: '600' },
  failBox: { backgroundColor: '#fdecea', borderRadius: 10, padding: 10, gap: 4 },
  failTitle: { color: colors.danger, fontWeight: '700' },
  failText: { color: colors.ink, fontSize: 13 },
  help: { color: colors.muted, fontSize: 13 },
});
