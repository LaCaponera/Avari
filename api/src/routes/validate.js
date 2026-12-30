import { HttpError } from '../middleware/errors.js';
import { categoryKeys } from '../repos/reference.js';

export const ITEM_STATUS = ['available', 'reserved', 'sold'];
export const ORDER_STATUS = ['pending', 'confirmed', 'cancelled'];
export const PAYMENT_METHODS = ['transfer', 'cash'];
export const SALE_CHANNELS = ['web', 'instagram', 'whatsapp', 'in_person', 'other'];

// Ids in URLs are positive integers; anything else is "not found" without
// reaching the database.
export function parseId(value) {
  const s = String(value);
  if (!/^[1-9]\d{0,9}$/.test(s)) throw new HttpError(404, 'No encontrado.');
  return Number(s);
}

// References like AV-024.
export function parseRef(value) {
  const s = String(value || '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{1,5}-\d{1,6}$/.test(s)) throw new HttpError(404, 'Esta prenda no existe.');
  return s;
}

export function parseOrderCode(value) {
  const s = String(value || '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z2-9]{6,12}$/.test(s)) throw new HttpError(404, 'No encontramos ese pedido.');
  return s;
}

// Every field read from a request body must be a plain string (or number):
// objects and arrays are rejected, which also closes NoSQL/operator injection.
function scalar(v) {
  if (v !== null && typeof v === 'object') throw new HttpError(400, 'Datos inválidos.');
  return v;
}

const str = (v) => {
  scalar(v);
  return typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim();
};

// Fields the owner types when creating or editing a garment.
export function parseItemFields(body, { partial = false } = {}) {
  const out = {};
  const errors = [];
  const take = (name, { required = false, max = 100 } = {}) => {
    if (partial && body[name] === undefined) return;
    const value = str(body[name]);
    if (required && !value) errors.push(name);
    else if (value.length > max) errors.push(name);
    else out[name] = value;
  };

  take('garment', { required: true, max: 40 });
  take('brand', { max: 40 });
  take('size', { required: true, max: 20 });
  take('color', { max: 30 });
  take('notes', { max: 500 });

  if (!partial || body.category !== undefined) {
    const category = str(body.category);
    if (!categoryKeys().includes(category)) errors.push('category');
    else out.category = category;
  }
  if (!partial || body.priceCordobas !== undefined) {
    const price = Number(str(body.priceCordobas).replace(/[^\d.]/g, ''));
    if (!Number.isFinite(price) || price < 1) errors.push('priceCordobas');
    else out.priceCordobas = Math.round(price);
  }

  if (!partial || body.condition !== undefined) {
    const condition = str(body.condition);
    if (condition && !CONDITIONS.includes(condition)) errors.push('condition');
    // Optional: empty clears it (on edit) or leaves it unknown (on create).
    else if (condition || body.condition !== undefined) out.condition = condition || null;
  }

  if (errors.length) throw new HttpError(400, 'Revisá los datos de la prenda.', { fields: errors });
  return out;
}

export const CONDITIONS = ['nueva_etiqueta', 'como_nueva', 'muy_buena', 'buena'];
export const PHOTO_LABELS = ['frente', 'espalda', 'etiqueta', 'detalle', 'uso'];

// Labels for extra photos: "espalda,etiqueta" or a single label. Unknown → none.
export function parsePhotoLabels(value) {
  scalar(value);
  return str(value)
    .split(',')
    .map((l) => l.trim())
    .map((l) => (PHOTO_LABELS.includes(l) ? l : null));
}

// Nicaraguan numbers have 8 digits; WhatsApp needs the 505 country code.
export function normalizePhone(value) {
  const digits = str(value).replace(/\D/g, '');
  if (digits.length === 8) return `505${digits}`;
  return digits;
}

export function parseOrderFields(body) {
  const errors = [];
  const itemRef = str(body.itemRef).toUpperCase();
  if (!/^[A-Z]{1,5}-\d{1,6}$/.test(itemRef)) errors.push('itemRef');
  const customerName = str(body.customerName);
  const customerPhone = normalizePhone(body.customerPhone);
  const paymentMethod = str(body.paymentMethod);
  const customerNote = str(body.customerNote).slice(0, 300);

  if (customerName.length < 2 || customerName.length > 80) errors.push('customerName');
  if (customerPhone.length < 8 || customerPhone.length > 15) errors.push('customerPhone');
  if (!PAYMENT_METHODS.includes(paymentMethod)) errors.push('paymentMethod');
  if (errors.length) throw new HttpError(400, 'Revisá tus datos para apartar.', { fields: errors });

  return { itemRef, customer: { customerName, customerPhone, paymentMethod, customerNote } };
}

export function parseSaleChannel(value) {
  const channel = str(value) || 'in_person';
  if (!SALE_CHANNELS.includes(channel) || channel === 'web') {
    throw new HttpError(400, 'Canal de venta inválido.');
  }
  return channel;
}

// --- Finances and offers ----------------------------------------------------

const MAX_CORDOBAS = 10_000_000;

// Whole córdobas. null/'' → null when allowed (to clear a value).
export function parseCordobas(value, { field, allowNull = false, min = 0 } = {}) {
  scalar(value);
  if (allowNull && (value === null || value === '')) return null;
  const n = Number(typeof value === 'string' ? value.replace(/[\s,C$]/gi, '') : value);
  if (!Number.isInteger(n) || n < min || n > MAX_CORDOBAS) throw new HttpError(400, 'Revisá el monto.', { fields: [field] });
  return n;
}

// Calendar day 'YYYY-MM-DD' that really exists (2026-02-30 is rejected).
export function parseDay(value, { field, optional = true } = {}) {
  scalar(value);
  if (optional && (value === undefined || value === null || value === '')) return null;
  const s = String(value);
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    throw new HttpError(400, 'Fecha inválida.', { fields: [field] });
  }
  return s;
}

export function parsePeriod(query, fallback) {
  const from = parseDay(query.from, { field: 'from' }) || fallback.from;
  const to = parseDay(query.to, { field: 'to' }) || fallback.to;
  const days = (new Date(to) - new Date(from)) / 86_400_000;
  if (days < 0 || days > 3 * 366) throw new HttpError(400, 'Elegí un periodo de hasta 3 años.', { fields: ['from', 'to'] });
  return { from, to };
}

// Final price paid (haggling). Optional: missing → the default price.
export function parseFinalPrice(body) {
  const v = body?.finalPriceCordobas;
  if (v === undefined || v === null || v === '') return null;
  return parseCordobas(v, { field: 'finalPriceCordobas', min: 1 });
}

// PATCH /items/:id/finance: only the fields present change; null clears.
export function parseItemFinance(body) {
  const out = {};
  if (body.costCordobas !== undefined) out.costCordobas = parseCordobas(body.costCordobas, { field: 'costCordobas', allowNull: true });
  if (body.purchaseId !== undefined) {
    scalar(body.purchaseId);
    out.purchaseId = body.purchaseId === null || body.purchaseId === '' ? null : parseIdField(body.purchaseId, 'purchaseId');
  }
  if (body.soldPriceCordobas !== undefined) out.soldPriceCordobas = parseCordobas(body.soldPriceCordobas, { field: 'soldPriceCordobas', min: 1 });
  return out;
}

function parseIdField(value, field) {
  const s = String(value);
  if (!/^[1-9]\d{0,9}$/.test(s)) throw new HttpError(400, 'Revisá los datos.', { fields: [field] });
  return Number(s);
}

// Offer: a price OR a percentage off, and an optional end day.
export function parseOffer(body, listPrice, now = new Date()) {
  scalar(body.priceCordobas);
  scalar(body.percentOff);
  let price;
  if (body.percentOff !== undefined && body.percentOff !== null && body.percentOff !== '') {
    const p = Number(body.percentOff);
    if (!Number.isInteger(p) || p < 1 || p > 90) throw new HttpError(400, 'El descuento va de 1% a 90%.', { fields: ['percentOff'] });
    price = Math.round(listPrice * (1 - p / 100));
  } else {
    price = parseCordobas(body.priceCordobas, { field: 'priceCordobas', min: 1 });
  }
  if (price >= listPrice) throw new HttpError(400, `La oferta tiene que ser menor que el precio (C$${listPrice}).`, { fields: ['priceCordobas'] });
  if (price < 1) throw new HttpError(400, 'Revisá el precio de oferta.', { fields: ['priceCordobas'] });
  // Ends at the END of that local day (Nicaragua, UTC−6).
  const endDay = parseDay(body.endsOn, { field: 'endsOn' });
  let endsAt = null;
  if (endDay) {
    endsAt = new Date(`${endDay}T23:59:59-06:00`);
    if (endsAt <= now) throw new HttpError(400, 'La fecha de fin ya pasó.', { fields: ['endsOn'] });
  }
  return { priceCordobas: price, endsAt };
}

export function parsePurchaseFields(body, { partial = false } = {}) {
  const out = {};
  const errors = [];
  const text = (name, max, required) => {
    if (partial && body[name] === undefined) return;
    const v = str(body[name]);
    if ((required && !v) || v.length > max) errors.push(name);
    else out[name] = v;
  };
  text('name', 60, true);
  text('supplier', 60, false);
  text('notes', 300, false);
  if (errors.length) throw new HttpError(400, 'Revisá los datos de la paca.', { fields: errors });
  if (!partial || body.costCordobas !== undefined) out.costCordobas = parseCordobas(body.costCordobas, { field: 'costCordobas' });
  if (!partial || body.purchasedOn !== undefined) out.purchasedOn = parseDay(body.purchasedOn, { field: 'purchasedOn' });
  if (body.pieceCount !== undefined) {
    const n = parseCordobas(body.pieceCount, { field: 'pieceCount', allowNull: true, min: 1 });
    if (n !== null && n > 5000) throw new HttpError(400, 'Revisá la cantidad de piezas.', { fields: ['pieceCount'] });
    out.pieceCount = n;
  }
  return out;
}

export function parseExpenseFields(body, kinds) {
  const kind = str(body.kind);
  if (!kinds.includes(kind)) throw new HttpError(400, 'Elegí el tipo de gasto.', { fields: ['kind'] });
  const note = str(body.note);
  if (note.length > 200) throw new HttpError(400, 'La nota es muy larga.', { fields: ['note'] });
  scalar(body.purchaseId);
  return {
    kind,
    amountCordobas: parseCordobas(body.amountCordobas, { field: 'amountCordobas', min: 1 }),
    spentOn: parseDay(body.spentOn, { field: 'spentOn' }),
    note,
    purchaseId: body.purchaseId === undefined || body.purchaseId === null || body.purchaseId === '' ? null : parseIdField(body.purchaseId, 'purchaseId'),
  };
}

export function parseClientRequestId(body) {
  const v = body?.clientRequestId;
  scalar(v);
  return typeof v === 'string' && /^[\w-]{6,64}$/.test(v) ? v : null;
}

// A sale made outside the website and the app (or a past period summed up).
export function parseOutsideSaleFields(body) {
  const description = str(body.description).replace(/\s+/g, ' ');
  if (!description) throw new HttpError(400, 'Escribí qué vendiste.', { fields: ['description'] });
  if (description.length > 120) throw new HttpError(400, 'La descripción es muy larga (máximo 120).', { fields: ['description'] });
  return {
    description,
    amountCordobas: parseCordobas(body.amountCordobas, { field: 'amountCordobas', min: 1 }),
    costCordobas: body.costCordobas === undefined ? null : parseCordobas(body.costCordobas, { field: 'costCordobas', allowNull: true }),
    soldOn: parseDay(body.soldOn, { field: 'soldOn' }),
  };
}

export const CAPITAL_KINDS = ['start', 'in', 'out', 'save', 'unsave', 'count'];

// A capital move. 'count' = "I counted the cash": the server turns it into an
// adjustment for the difference.
export function parseCapitalMove(body) {
  const kind = str(body.kind);
  if (!CAPITAL_KINDS.includes(kind)) throw new HttpError(400, 'Tipo de movimiento inválido.', { fields: ['kind'] });
  const note = str(body.note);
  if (note.length > 200) throw new HttpError(400, 'La nota es muy larga.', { fields: ['note'] });
  const min = kind === 'start' || kind === 'count' ? 0 : 1;
  return {
    kind,
    amountCordobas: parseCordobas(body.amountCordobas, { field: 'amountCordobas', min }),
    savedCordobas: kind === 'start' && body.savedCordobas !== undefined ? parseCordobas(body.savedCordobas, { field: 'savedCordobas', allowNull: true }) : null,
    movedOn: parseDay(body.movedOn, { field: 'movedOn' }),
    note,
  };
}
