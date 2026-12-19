/**
 * AdMob configuration template for PixelPro Android (Capacitor).
 *
 * Replace the Google official TEST unit IDs below with your real
 * AdMob IDs from https://apps.admob.com before publishing to Play Store.
 *
 * Keep IS_TEST_MODE = true during development so your AdMob account
 * is never flagged for invalid test traffic.
 */
export const ADMOB_CONFIG = {
  IS_TEST_MODE: true,

  // Put your real AdMob App ID inside android/app/src/main/AndroidManifest.xml
  // Test App ID: ca-app-pub-3940256099942544~3347511713
  ANDROID_APP_ID: 'ca-app-pub-3940256099942544~3347511713',

  // Official Google Android Test Ad Unit IDs (replace before release)
  BANNER_AD_UNIT_ID: 'ca-app-pub-3940256099942544/6300978111',
  INTERSTITIAL_AD_UNIT_ID: 'ca-app-pub-3940256099942544/1033173712',
  REWARDED_AD_UNIT_ID: 'ca-app-pub-3940256099942544/5224354917',
} as const;
