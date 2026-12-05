// Small touch feedback for the moments that matter: a tap that changes data,
// a sale, a photo taken. Never required: if the phone has no motor (or this
// is the web build) the calls just do nothing.
import * as Haptics from 'expo-haptics';

const quiet = (p) => p?.catch?.(() => {});

export const haptics = {
  tap: () => quiet(Haptics.selectionAsync()),
  press: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  shutter: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  success: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
