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

// Fields Daniel types when creating or editing a garment.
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

  if (errors.length) throw new HttpError(400, 'Revisá los datos de la prenda.', { fields: errors });
  return out;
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
