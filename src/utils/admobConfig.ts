/**
 * Production AdMob configuration for ResizoKB / PixelPro Android (Capacitor).
 *
 * App ID is also injected into android/app/src/main/AndroidManifest.xml by
 * .github/workflows/build-apk.yml during cloud Android builds.
 */
export const ADMOB_CONFIG = {
  IS_TEST_MODE: false,

  // Real AdMob App ID (contains ~)
  ANDROID_APP_ID: 'ca-app-pub-2490433299393337~7400417094',

  // Real AdMob Ad Unit IDs (contain /)
  BANNER_AD_UNIT_ID: 'ca-app-pub-2490433299393337/4403854134',
  INTERSTITIAL_AD_UNIT_ID: 'ca-app-pub-2490433299393337/8089461047',

  // Policy-safe interstitial pacing
  INTERSTITIAL_EVERY_N_SAVES: 2,
  INTERSTITIAL_COOLDOWN_MS: 75_000,
} as const;
