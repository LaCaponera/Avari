# RFC 0104 — [DEPENDENCY RFC] `@react-native-community/netinfo`

**Status:** Accepted · **Scope:** `mobile/` · **Version:** 12.0.1 (exact version listed for SDK 58)

## Need
Know when the phone goes offline/online: show the offline state at once,
fail fast instead of waiting for a 30-second timeout, and flush the outbox
on reconnect.

## Alternatives
- **Custom polling (`fetch /api/health` every N seconds):** costs battery and data, and reacts slowly. We still treat a failed request as offline, so NetInfo is an optimization, not the only signal.
- **Chosen:** NetInfo, listed in the Expo SDK and included in Expo Go.

## Security footprint
- **OS permissions (Android):** `ACCESS_NETWORK_STATE` and `ACCESS_WIFI_STATE`,
  both normal (install-time, no prompt). We read only `isConnected` /
  `isInternetReachable`; we never read SSID or IP details (on iOS, SSID would need a location permission that we do not request).
- `npm audit`: 0. Zero JS dependencies.

## Decision
Accepted. Only `src/data/network.js` imports it.
