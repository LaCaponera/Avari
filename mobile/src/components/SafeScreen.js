// A full-screen modal's body that keeps clear of the notch, the clock and the
// home bar. Phone: SafeAreaView. Web version (SafeScreen.web.js): CSS
// safe-area insets, because the installed iPhone web app draws under the
// status bar and a modal there did not get the insets from the root provider.
import { SafeAreaView } from 'react-native-safe-area-context';

export function SafeScreen({ style, children }) {
  return (
    <SafeAreaView style={style} edges={['top', 'bottom']}>
      {children}
    </SafeAreaView>
  );
}
