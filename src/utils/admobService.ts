import { ADMOB_CONFIG } from './admobConfig';

interface AdMobPluginBridge {
  initialize(options?: {
    initializeForTesting?: boolean;
    testingDevices?: string[];
    requestTrackingAuthorization?: boolean;
  }): Promise<void>;
  showBanner(options: {
    adId: string;
    adSize: string;
    position: string;
    margin?: number;
    isTesting?: boolean;
  }): Promise<void>;
  hideBanner(): Promise<void>;
  resumeBanner(): Promise<void>;
  prepareInterstitial(options: { adId: string; isTesting?: boolean }): Promise<void>;
  showInterstitial(): Promise<void>;
  addListener?: (
    eventName: string,
    listenerFunc: (...args: unknown[]) => void
  ) => Promise<{ remove?: () => Promise<void> }>;
}

interface CapacitorAdMobGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    AdMob?: AdMobPluginBridge;
  };
}

function getAdMobPlugin(): AdMobPluginBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const cap = (window as unknown as { Capacitor?: CapacitorAdMobGlobal }).Capacitor;
  if (!cap) return undefined;
  if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) {
    return undefined;
  }
  return cap.Plugins?.AdMob;
}

let initialized = false;
let initializingPromise: Promise<boolean> | null = null;
let interstitialReady = false;
let preparingInterstitial = false;
let showingInterstitial = false;
let bannerActive = false;
let saveActionCount = 0;
let lastInterstitialShownAt = 0;

const BANNER_EVENT = 'pixelpro:adbanner';

function emitBannerState(active: boolean) {
  bannerActive = active;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BANNER_EVENT, { detail: { active } }));
  }
}

export function isBannerAdActive(): boolean {
  return bannerActive;
}

export function subscribeBannerAdState(cb: (active: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<{ active: boolean }>).detail;
    cb(Boolean(detail?.active));
  };
  window.addEventListener(BANNER_EVENT, handler);
  return () => window.removeEventListener(BANNER_EVENT, handler);
}

async function prepareNextInterstitial(): Promise<void> {
  const admob = getAdMobPlugin();
  if (!admob || preparingInterstitial || interstitialReady) return;
  preparingInterstitial = true;
  try {
    await admob.prepareInterstitial({
      adId: ADMOB_CONFIG.INTERSTITIAL_AD_UNIT_ID,
      isTesting: ADMOB_CONFIG.IS_TEST_MODE,
    });
    interstitialReady = true;
  } catch {
    interstitialReady = false;
  } finally {
    preparingInterstitial = false;
  }
}

/**
 * Initializes Google AdMob on native Android builds, shows a bottom adaptive
 * banner ad, and preloads the first interstitial ad. No-op in web browsers.
 */
export async function initAdMobAndShowBanner(): Promise<boolean> {
  const admob = getAdMobPlugin();
  if (!admob) return false;

  if (initialized) {
    if (!bannerActive) {
      try {
        await admob.showBanner({
          adId: ADMOB_CONFIG.BANNER_AD_UNIT_ID,
          adSize: 'ADAPTIVE_BANNER',
          position: 'BOTTOM_CENTER',
          margin: 0,
          isTesting: ADMOB_CONFIG.IS_TEST_MODE,
        });
        emitBannerState(true);
      } catch {
        // ignore transient ad fill errors
      }
    }
    return true;
  }

  if (initializingPromise) return initializingPromise;

  initializingPromise = (async () => {
    try {
      await admob.initialize({
        initializeForTesting: ADMOB_CONFIG.IS_TEST_MODE,
      });
      initialized = true;

      // Best-effort listeners to keep banner & interstitial preload in sync
      if (typeof admob.addListener === 'function') {
        try {
          await admob.addListener('bannerAdLoaded', () => emitBannerState(true));
          await admob.addListener('bannerAdFailedToLoad', () => emitBannerState(false));
          await admob.addListener('interstitialAdDismissed', () => {
            showingInterstitial = false;
            interstitialReady = false;
            admob.resumeBanner().catch(() => {});
            prepareNextInterstitial().catch(() => {});
          });
          await admob.addListener('interstitialAdFailedToShow', () => {
            showingInterstitial = false;
            interstitialReady = false;
            admob.resumeBanner().catch(() => {});
            prepareNextInterstitial().catch(() => {});
          });
        } catch {
          // listener registration is optional
        }
      }

      try {
        await admob.showBanner({
          adId: ADMOB_CONFIG.BANNER_AD_UNIT_ID,
          adSize: 'ADAPTIVE_BANNER',
          position: 'BOTTOM_CENTER',
          margin: 0,
          isTesting: ADMOB_CONFIG.IS_TEST_MODE,
        });
        emitBannerState(true);
      } catch {
        emitBannerState(false);
      }

      prepareNextInterstitial().catch(() => {});
      return true;
    } catch {
      return false;
    } finally {
      initializingPromise = null;
    }
  })();

  return initializingPromise;
}

/**
 * Policy-safe interstitial trigger after a successful Save / PDF / ZIP export.
 * Enforces both a save-count interval and a minimum cooldown between ads.
 */
export function maybeShowInterstitialAfterSave(): void {
  const admob = getAdMobPlugin();
  if (!admob || !initialized || showingInterstitial) return;

  saveActionCount += 1;

  const now = Date.now();
  const cooledDown = now - lastInterstitialShownAt >= ADMOB_CONFIG.INTERSTITIAL_COOLDOWN_MS;
  const hitSaveInterval = saveActionCount % ADMOB_CONFIG.INTERSTITIAL_EVERY_N_SAVES === 0;

  if (!interstitialReady) {
    prepareNextInterstitial().catch(() => {});
    return;
  }

  if (!hitSaveInterval || !cooledDown) return;

  showingInterstitial = true;
  window.setTimeout(async () => {
    try {
      await admob.hideBanner().catch(() => {});
      await admob.showInterstitial();
      lastInterstitialShownAt = Date.now();
      interstitialReady = false;
    } catch {
      showingInterstitial = false;
      interstitialReady = false;
      admob.resumeBanner().catch(() => {});
      prepareNextInterstitial().catch(() => {});
    }
  }, 600);
}
