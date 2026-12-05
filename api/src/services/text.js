// Customer-facing text is Spanish (Nicaragua). Code and comments are English.
import { config } from '../config.js';
import { categoryLabel } from '../repos/reference.js';

export function formatCordobas(amount) {
  return `C$${Number(amount).toLocaleString('en-US')}`;
}

// "Camisa Adidas" / "Vestido" when there is no brand.
export function itemTitle(item) {
  return [item.garment, item.brand].filter(Boolean).join(' ');
}

function hashtag(text) {
  return (
    '#' +
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase()
  );
}

// The Instagram caption is generated from the same data the owner typed once.
// Instagram captions do not make links clickable, so we point to the bio.
export function instagramCaption(item) {
  const lines = [
    `${itemTitle(item)} · Talla ${item.size}`,
    item.color ? `Color: ${item.color}` : null,
    item.offer?.active
      ? `OFERTA: ${formatCordobas(item.offer.priceCordobas)} (antes ${formatCordobas(item.priceCordobas)})`
      : formatCordobas(item.priceCordobas),
    item.notes ? `\n${item.notes}` : null,
    '',
    `Ref. ${item.ref}`,
    'Consultá por WhatsApp o apartala en la tienda web de Avari (link en la bio).',
    '',
    ['#avari', '#ropadesegundamano', '#nicaragua', hashtag(categoryLabel(item.category))]
      .concat(item.brand ? [hashtag(item.brand)] : [])
      .join(' '),
  ];
  return lines.filter((l) => l !== null).join('\n');
}

export function whatsappLink(message) {
  const number = config.store.whatsappNumber;
  const text = encodeURIComponent(message);
  return number ? `https://wa.me/${number}?text=${text}` : `https://wa.me/?text=${text}`;
}
