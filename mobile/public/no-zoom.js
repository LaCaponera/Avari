// The installed app must feel like an app, not a web page: no pinch zoom, no
// double-tap zoom, no zoom that sticks after typing in a field. The viewport
// meta tag asks for this, but iPhone Safari ignores user-scalable=no, so the
// gestures are also cancelled here. (A separate file: the CSP has no inline
// scripts.) Text size for low vision stays available through iOS Settings ›
// Display › Text Size, which the app follows.
(function () {
  var stop = function (e) { e.preventDefault(); };
  document.addEventListener('gesturestart', stop, { passive: false });
  document.addEventListener('gesturechange', stop, { passive: false });
  document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // Double-tap zoom is off through touch-action in index.html (cancelling
  // touchend here would also swallow quick second taps on buttons).
})();
