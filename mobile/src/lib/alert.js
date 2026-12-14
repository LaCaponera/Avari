// Alert for the whole app. On the phone it is React Native's native Alert.
// The web build swaps in alert.web.js, because react-native-web's Alert does
// nothing (every confirmation would silently fail in Safari).
export { Alert } from 'react-native';

// Only the web build needs a host component; on the phone it renders nothing.
export function AlertHost() {
  return null;
}
