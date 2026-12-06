// Serves the built website (web/dist) from the API server: one URL, one
// deploy, no CORS. Three jobs:
//
//  1. Static files. Files under /assets/ have a content hash in their name, so
//     browsers may keep them for a year. Brotli/gzip copies made at build time
//     (web/scripts/precompress.mjs) are sent when the browser accepts them:
//     ~70 % less to download on a phone, with no compression work per request.
//  2. Link previews. WhatsApp, Instagram and Facebook do not run JavaScript:
//     they read the <meta> tags of the HTML. For a garment page (/p/AV-012) the
//     HTML is sent with that garment's photo, price and size, so a shared link
//     shows a real card instead of the generic store preview.
//  3. Client routes: known paths answer 200 with the app; unknown ones still
//     get the app (which shows its 404 page) but with a real 404 status.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import * as Items from './repos/items.js';
import { publicStoreId } from './repos/reference.js';
import { CONDITION_LABELS, currentPrice } from './services/presenters.js';
import { photoUrls } from './services/photos.js';
import { formatCordobas, itemTitle } from './services/text.js';

const CLIENT_ROUTES = /^\/(?:catalogo(?:\/[\w-]+)?|c\/[\w-]+|p\/[\w-]+(?:\/apartar)?|pedido\/[\w-]+|admin(?:\/[\w-]+)?)?\/?$/i;
const ITEM_ROUTE = /^\/p\/([A-Za-z]{1,5}-\d{1,6})(?:\/apartar)?\/?$/;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// JSON inside <script>: "</script>" in data must not close the tag.
const safeJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

// --- 1. static files with precompressed copies ----------------------------------

const ENCODINGS = [
  { name: 'br', ext: '.br' },
  { name: 'gzip', ext: '.gz' },
];

function precompressed(dist) {
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const accepts = req.headers['accept-encoding'] || '';
    const file = path.join(dist, decodeURIComponent(req.path));
    if (!file.startsWith(dist + path.sep)) return next(); // no path traversal
    for (const enc of ENCODINGS) {
      if (!new RegExp(`\\b${enc.name}\\b`).test(accepts)) continue;
      const candidate = file + enc.ext;
      if (!existsSync(candidate) || !statSync(candidate).isFile()) continue;
      res.set({
        'Content-Encoding': enc.name,
        'Content-Type': res.type(path.extname(file)).get('Content-Type'),
        'Cache-Control': cacheFor(req.path),
        Vary: 'Accept-Encoding',
      });
      return res.sendFile(candidate);
    }
    next();
  };
}

const cacheFor = (p) => (p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');

// --- 2. link previews ------------------------------------------------------------

function originFor(req) {
  return config.publicUrl || `${req.protocol}://${req.get('host')}`;
}

function absolute(url, origin) {
  if (!url) return url;
  return /^https?:\/\//.test(url) ? url : `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

// Replaces the content of a <meta property|name="key"> tag, or adds it.
function setMeta(html, attr, key, value) {
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
  const re = new RegExp(`<meta ${attr}="${key.replace(/[.:]/g, '\\$&')}"[^>]*>`);
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`);
}

export function renderShell(template, meta) {
  let html = template.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(meta.title)}</title>`);
  html = setMeta(html, 'name', 'description', meta.description);
  html = setMeta(html, 'property', 'og:type', meta.type || 'website');
  html = setMeta(html, 'property', 'og:title', meta.title);
  html = setMeta(html, 'property', 'og:description', meta.description);
  html = setMeta(html, 'property', 'og:image', meta.image);
  html = setMeta(html, 'property', 'og:url', meta.url);
  html = setMeta(html, 'name', 'twitter:card', 'summary_large_image');
  if (meta.imageWidth) {
    html = setMeta(html, 'property', 'og:image:width', String(meta.imageWidth));
    html = setMeta(html, 'property', 'og:image:height', String(meta.imageHeight));
  }
  if (meta.imageAlt) html = setMeta(html, 'property', 'og:image:alt', meta.imageAlt);
  if (meta.jsonLd) html = html.replace('</head>', `    <script type="application/ld+json">${safeJson(meta.jsonLd)}</script>\n  </head>`);
  html = html.replace('</head>', `    <link rel="canonical" href="${escapeHtml(meta.url)}" />\n  </head>`);
  return html;
}

async function itemMeta(ref, origin) {
  const item = await Items.findByRef(publicStoreId(), ref.toUpperCase());
  if (!item) return null;
  const title = itemTitle(item);
  const price = formatCordobas(currentPrice(item));
  const urls = photoUrls(item.photo, origin);
  const sold = item.status === 'sold';
  const bits = [
    sold ? 'Vendida' : item.offer?.active ? `${price} (antes ${formatCordobas(item.priceCordobas)})` : price,
    `Talla ${item.size}`,
    item.condition ? `Estado: ${CONDITION_LABELS[item.condition]}` : null,
    item.status === 'reserved' ? 'Apartada' : null,
  ].filter(Boolean);
  const image = absolute(urls.instagram || urls.large || urls.card, origin);
  return {
    type: 'product',
    title: `${title}, talla ${item.size} · ${sold ? 'Vendida' : price} · AVARI`,
    description: `${bits.join(' · ')}. Pieza única de segunda mano en AVARI. Consultá por WhatsApp o apartala.`,
    image,
    imageWidth: urls.placeholder ? null : 1080,
    imageHeight: urls.placeholder ? null : 1350,
    imageAlt: `${title}, talla ${item.size}`,
    url: `${origin}/p/${item.ref}`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: title,
      sku: item.ref,
      brand: item.brand ? { '@type': 'Brand', name: item.brand } : undefined,
      image: [image],
      description: item.notes || undefined,
      itemCondition: 'https://schema.org/UsedCondition',
      offers: {
        '@type': 'Offer',
        priceCurrency: 'NIO',
        price: currentPrice(item),
        availability: sold ? 'https://schema.org/SoldOut' : item.status === 'reserved' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
        url: `${origin}/p/${item.ref}`,
      },
    },
  };
}

function defaultMeta(template, origin, reqPath) {
  const get = (re) => template.match(re)?.[1] || '';
  return {
    title: get(/<title>([^<]*)<\/title>/),
    description: get(/<meta name="description" content="([^"]*)"/),
    image: absolute(get(/<meta property="og:image" content="([^"]*)"/), origin),
    url: `${origin}${reqPath === '/' ? '' : reqPath}`,
  };
}

// --- mount ---------------------------------------------------------------------

export function mountWeb(app, dist) {
  const indexFile = path.join(dist, 'index.html');
  if (!existsSync(indexFile)) return;
  // Re-read the page shell when a new build replaces it (cheap stat), so
  // `npm run build:web` takes effect without restarting the API.
  let template = readFileSync(indexFile, 'utf8');
  let builtAt = statSync(indexFile).mtimeMs;
  const currentTemplate = () => {
    try {
      const m = statSync(indexFile).mtimeMs;
      if (m !== builtAt) {
        template = readFileSync(indexFile, 'utf8');
        builtAt = m;
      }
    } catch {
      // build in progress: keep the last good shell
    }
    return template;
  };

  app.use(precompressed(dist));
  app.use(
    express.static(dist, {
      index: false,
      setHeaders: (res, file) => res.set('Cache-Control', cacheFor('/' + path.relative(dist, file).split(path.sep).join('/'))),
    }),
  );

  app.get(/^\/(?!api\/|uploads\/).*/, async (req, res, next) => {
    try {
      const template = currentTemplate();
      const origin = originFor(req);
      const match = req.path.match(ITEM_ROUTE);
      const meta = (match && (await itemMeta(match[1], origin))) || defaultMeta(template, origin, req.path);
      // The garment's page can change (sold, new price): browsers revalidate.
      res.status(CLIENT_ROUTES.test(req.path) ? 200 : 404).set('Cache-Control', 'no-cache').type('html').send(renderShell(template, meta));
    } catch (error) {
      next(error);
    }
  });
}
