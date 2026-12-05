// Shape documents for each audience. Customers never see order ids, phones,
// Instagram internals or bank details unless they own the order.
import { config } from '../config.js';
import { categoryLabel } from '../repos/reference.js';
import { photoUrls } from './photos.js';
import { formatCordobas, instagramCaption, itemTitle, whatsappLink } from './text.js';

export function originOf(req) {
  return `${req.protocol}://${req.get('host')}`;
}

export function inquiryMessage(item) {
  return `Hola, Avari. Me interesa la prenda ${item.ref}: ${itemTitle(item)}, talla ${item.size}. ¿Me podés dar más detalles?`;
}

export function notifyMessage(order) {
  const method = order.paymentMethod === 'transfer' ? 'transferencia' : 'efectivo al retirar';
  return `Hola, Avari. Acabo de apartar la prenda ${order.itemRef} (${order.itemTitle}). Mi código de pedido es ${order.code}. Voy a pagar con ${method}.`;
}

// Offer as customers see it: the price to pay is priceCordobas; the offer
// block explains the discount. An ended offer is simply not shown.
function publicOffer(item) {
  if (!item.offer?.active) return null;
  return {
    originalPriceCordobas: item.priceCordobas,
    originalPriceLabel: formatCordobas(item.priceCordobas),
    percentOff: Math.round((1 - item.offer.priceCordobas / item.priceCordobas) * 100),
    endsAt: item.offer.endsAt || null,
  };
}

export const CONDITION_LABELS = {
  nueva_etiqueta: 'Nueva con etiqueta',
  como_nueva: 'Como nueva',
  muy_buena: 'Muy buena',
  buena: 'Buena',
};

const LABEL_NAMES = { frente: 'Frente', espalda: 'Espalda', etiqueta: 'Etiqueta', detalle: 'Detalle', uso: 'Detalle de uso' };

// Cover first, then the extra photos in order. Ids let the owner apps
// remove a photo or make it the cover; they reveal nothing to customers.
function gallery(item, origin) {
  const cover = { id: String(item.photo.id), label: null, labelText: null, ...photoUrls(item.photo, origin) };
  const extras = (item.extraPhotos || []).map((x) => ({
    id: String(x.id),
    label: x.label || null,
    labelText: x.label ? LABEL_NAMES[x.label] : null,
    ...photoUrls(x, origin),
  }));
  return [cover, ...extras];
}

export const currentPrice = (item) => (item.offer?.active ? item.offer.priceCordobas : item.priceCordobas);

export function publicItem(item, origin) {
  return {
    ref: item.ref,
    title: itemTitle(item),
    garment: item.garment,
    brand: item.brand,
    size: item.size,
    color: item.color,
    category: item.category,
    categoryLabel: categoryLabel(item.category),
    priceCordobas: currentPrice(item),
    priceLabel: formatCordobas(currentPrice(item)),
    offer: publicOffer(item),
    condition: item.condition ?? null,
    conditionLabel: item.condition ? CONDITION_LABELS[item.condition] : null,
    notes: item.notes,
    status: item.status,
    photo: photoUrls(item.photo, origin),
    photos: gallery(item, origin),
    whatsappUrl: whatsappLink(inquiryMessage(item)),
    createdAt: item.createdAt,
  };
}

export function adminItem(item, origin) {
  return {
    ...publicItem(item, origin),
    id: String(item.id),
    activeOrder: item.activeOrderId ? String(item.activeOrderId) : null,
    soldAt: item.soldAt || null,
    saleChannel: item.saleChannel || null,
    instagram: {
      status: item.instagram?.status || 'none',
      mediaId: item.instagram?.mediaId || null,
      permalink: item.instagram?.permalink || null,
      lastError: item.instagram?.lastError || null,
      attempts: item.instagram?.attempts || 0,
    },
    caption: instagramCaption(item),
    updatedAt: item.updatedAt,
    // Owner-only: never part of publicItem.
    listPriceCordobas: item.priceCordobas,
    offerSettings: item.offer ? { priceCordobas: item.offer.priceCordobas, endsAt: item.offer.endsAt || null, active: item.offer.active } : null,
    costCordobas: item.costCordobas ?? null,
    purchase: item.purchase ? { id: String(item.purchase.id), name: item.purchase.name } : null,
    soldPriceCordobas: item.soldPriceCordobas ?? null,
  };
}

export function adminPurchase(p) {
  return { ...p, id: String(p.id) };
}

export function adminExpense(e) {
  return { ...e, id: String(e.id), purchase: e.purchase ? { id: String(e.purchase.id), name: e.purchase.name } : null };
}

export function paymentInstructions(order) {
  if (order.paymentMethod === 'transfer') {
    return {
      method: 'transfer',
      title: 'Pago por transferencia o depósito',
      details: config.store.bankDetails || 'Avari te enviará los datos de la cuenta por WhatsApp.',
      next: 'Hacé la transferencia y enviá el comprobante por WhatsApp. Avari confirma la venta cuando verifica el depósito.',
    };
  }
  return {
    method: 'cash',
    title: 'Pago en efectivo al retirar',
    details: config.store.pickupDetails || 'Avari te escribirá para coordinar la entrega.',
    next: 'Pagás en efectivo cuando retirás la prenda. Avari confirma la venta al recibir el pago.',
  };
}

// For the customer who created the order (they know the code).
export function customerOrder(order, origin) {
  return {
    code: order.code,
    status: order.status,
    itemRef: order.itemRef,
    itemTitle: order.itemTitle,
    priceLabel: formatCordobas(order.priceCordobas),
    photo: photoUrls(order.photo, origin),
    paymentMethod: order.paymentMethod,
    payment: paymentInstructions(order),
    notifyWhatsappUrl: whatsappLink(notifyMessage(order)),
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
  };
}

export function adminOrder(order, origin) {
  return {
    id: String(order.id),
    code: order.code,
    status: order.status,
    itemId: String(order.itemId),
    itemRef: order.itemRef,
    itemTitle: order.itemTitle,
    priceCordobas: order.priceCordobas,
    priceLabel: formatCordobas(order.priceCordobas),
    photo: photoUrls(order.photo, origin),
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerWhatsappUrl: `https://wa.me/${order.customerPhone.replace(/\D/g, '')}`,
    customerNote: order.customerNote,
    paymentMethod: order.paymentMethod,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    confirmedAt: order.confirmedAt || null,
    cancelledAt: order.cancelledAt || null,
    cancelReason: order.cancelReason || null,
  };
}
