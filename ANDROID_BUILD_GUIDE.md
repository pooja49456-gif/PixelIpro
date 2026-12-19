# PixelPro — Android APK / AAB & AdMob Build Guide

This project is pre-configured with `capacitor.config.json`, `src/utils/admobConfig.ts`, and an online-only gate (`src/components/OnlineGate.tsx`) that automatically detects real internet connectivity inside both browsers and Android Capacitor WebViews.

## 1. Export & Install Dependencies (on your computer)

Download or clone this project, open a terminal in the project folder, and run:

```bash
npm install
npm install @capacitor/core @capacitor/android @capacitor/network @capacitor-community/admob
npm install -D @capacitor/cli
```

## 2. Build Web Assets & Create Android Project

```bash
npm run build
npx cap add android
npx cap sync android
```

## 3. Configure Android Permissions & AdMob App ID

Open `android/app/src/main/AndroidManifest.xml`:

1. Ensure these permissions exist inside `<manifest>`:

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
```

2. Add your **AdMob App ID** inside `<application>` (currently using Google's official test ID — replace with your real ID from AdMob before release):

```xml
<meta-data
    android:name="com.google.android.gms.ads.APPLICATION_ID"
    android:value="ca-app-pub-3940256099942544~3347511713" />
```

3. Replace the test unit IDs inside `src/utils/admobConfig.ts` with your real Banner / Interstitial / Rewarded IDs and set `IS_TEST_MODE: false` before building the Play Store release.

## 4. Initialize AdMob in Your App

When ready to show real ads on Android, initialize AdMob using `@capacitor-community/admob`:

```ts
import { AdMob, BannerAdPosition, BannerAdSize } from '@capacitor-community/admob';
import { ADMOB_CONFIG } from './utils/admobConfig';

export async function initAdMob() {
  await AdMob.initialize({
    initializeForTesting: ADMOB_CONFIG.IS_TEST_MODE,
  });

  await AdMob.showBanner({
    adId: ADMOB_CONFIG.BANNER_AD_UNIT_ID,
    adSize: BannerAdSize.ADAPTIVE_BANNER,
    position: BannerAdPosition.BOTTOM_CENTER,
    isTesting: ADMOB_CONFIG.IS_TEST_MODE,
  });
}
```

Rebuild and sync after any web code edit:

```bash
npm run build && npx cap sync android
```

## 5. Generate APK & Play Store AAB

Open the Android project in Android Studio:

```bash
npx cap open android
```

- **Test APK**: `Build → Build Bundle(s) / APK(s) → Build APK(s)`
- **Play Store AAB (signed)**: `Build → Generate Signed Bundle / APK → Android App Bundle` (create or select your `.jks` keystore and keep it backed up safely!)

Upload the resulting `app-release.aab` file directly to Google Play Console.
