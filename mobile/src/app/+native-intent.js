// Deep-link guard. Every link that opens the app (avari://…, a tapped
// notification, another app) passes through here BEFORE any screen loads.
// Only known screens with well-formed parameters get through; everything
// else opens "Hoy". Query strings are dropped: no screen reads them,
// so nothing from outside can inject parameters.
const ALLOWED = [
  /^\/?$/,
  /^\/inventory\/?$/,
  /^\/orders\/?$/,
  /^\/new\/?$/,
  /^\/login\/?$/,
  /^\/finance\/?$/,
  /^\/finance\/missing\/?$/,
  /^\/item\/[1-9]\d{0,11}\/?$/,
  /^\/purchase\/[1-9]\d{0,11}\/?$/,
  /^\/purchase\/new\/?$/,
  /^\/expense\/new\/?$/,
];

export function redirectSystemPath({ path }) {
  try {
    const url = new URL(path, 'avari://app');
    if (url.protocol !== 'avari:') return '/'; // https://…, javascript:, other apps' schemes
    // avari://item/12 parses as host "item", path "/12": rebuild the route.
    const route = url.host && url.host !== 'app' ? `/${url.host}${url.pathname}` : url.pathname || '/';
    const clean = decodeURIComponent(route).replace(/\/{2,}/g, '/');
    return ALLOWED.some((re) => re.test(clean)) ? clean : '/';
  } catch {
    return '/'; // never crash on a malformed link
  }
}
