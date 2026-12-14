// Registers the service worker that lets /app open without signal after the
// first visit (a separate file because the CSP forbids inline scripts).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
  });
}
