import { isAppleMobile } from './gloveLink.ts';

/** Opened from the home screen icon (full screen), not in a browser tab. */
export const isHomeScreenApp = () =>
  typeof window !== 'undefined' &&
  ((navigator as any).standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches);

/** An iPhone or iPad browser tab, where people add the app themselves from the Share menu. */
export const canAddToHomeScreen = () => isAppleMobile() && !isHomeScreenApp();

/** iPhones may refuse dictation to home screen apps; the keyboard's own microphone still types. */
export const HOME_SCREEN_DICTATION =
  "Dictation isn't working in the home screen app. Tap the text box and use the microphone on your keyboard, or open Easy ASL in Safari.";
