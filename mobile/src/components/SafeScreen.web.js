// Web version of SafeScreen.js. env(safe-area-inset-*) is what Safari reports
// for the clock/notch and the home bar in the installed web app
// (viewport-fit=cover + black-translucent status bar). A floor of 12 px on
// top keeps the buttons off the very edge in a normal browser tab too.
import { View } from 'react-native';

const insets = {
  paddingTop: 'max(12px, env(safe-area-inset-top))',
  paddingBottom: 'env(safe-area-inset-bottom)',
  paddingLeft: 'env(safe-area-inset-left)',
  paddingRight: 'env(safe-area-inset-right)',
};

export function SafeScreen({ style, children }) {
  return <View style={[style, insets]}>{children}</View>;
}
