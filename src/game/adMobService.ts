import { isDeviceOnline } from './networkGuard';

export type AdConsentMode = 'personalized' | 'non-personalized';
export type AdPlatform = 'android' | 'ios' | 'web';
export type AdProviderKind =
  | 'capacitor-admob'
  | 'native-bridge'
  | 'web-h5-ads'
  | 'test-preview';
export type BannerDisplayMode = 'native' | 'adsense' | 'test-preview';
export type AdFormat = 'banner' | 'interstitial' | 'rewarded';

export const AD_CONSENT_STORAGE_KEY = 'ai-craft:admob-consent:v1';

/**
 * Configured Google AdMob App ID and live Banner Ad Unit ID for this application.
 * Additional Interstitial and Rewarded Ad Unit IDs can be supplied via
 * VITE_ADMOB_INTERSTITIAL_ID and VITE_ADMOB_REWARDED_ID.
 */
export const DEFAULT_ADMOB_APP_ID = 'ca-app-pub-1864319764138801~1136084627';
export const DEFAULT_ADMOB_BANNER_UNIT_ID = 'ca-app-pub-1864319764138801/9509785707';

/**
 * Official public Google AdMob Test Ad Unit IDs documented by Google Developers.
 * Safe to ship as default unit IDs during development and web preview.
 */
export const GOOGLE_TEST_AD_UNITS = {
  android: {
    appId: 'ca-app-pub-3940256099942544~3347511713',
    banner: 'ca-app-pub-3940256099942544/6300978111',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  ios: {
    appId: 'ca-app-pub-3940256099942544~1458002511',
    banner: 'ca-app-pub-3940256099942544/2934735716',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
  },
} as const;

export interface AdMobConfig {
  platform: AdPlatform;
  testMode: boolean;
  appId: string;
  bannerAdUnitId: string;
  interstitialAdUnitId: string;
  rewardedAdUnitId: string;
  adSenseClientId: string;
  adSenseBannerSlot: string;
  interstitialCooldownMs: number;
  interstitialMinActions: number;
}

export interface InterstitialCapState {
  completedActions: number;
  lastShownAtMs: number | null;
}

export interface RewardedAdResult {
  rewarded: boolean;
  provider: AdProviderKind;
  adUnitId: string;
  reason?: 'completed' | 'dismissed_early' | 'offline' | 'unavailable';
}

export interface InterstitialAdResult {
  shown: boolean;
  provider: AdProviderKind;
  adUnitId: string;
  reason?: 'shown' | 'frequency_capped' | 'offline' | 'unavailable';
}

export interface TestAdRequest {
  id: string;
  format: 'interstitial' | 'rewarded';
  adUnitId: string;
  rewardLabel?: string;
  placementReason: string;
  durationSec: number;
  consent: AdConsentMode;
}

interface CapacitorAdMobPlugin {
  initialize?: (options?: Record<string, unknown>) => Promise<void> | void;
  showBanner?: (options: Record<string, unknown>) => Promise<void> | void;
  hideBanner?: () => Promise<void> | void;
  prepareInterstitial?: (options: Record<string, unknown>) => Promise<void> | void;
  showInterstitial?: () => Promise<void> | void;
  prepareRewardVideoAd?: (options: Record<string, unknown>) => Promise<void> | void;
  showRewardVideoAd?: () => Promise<{ type?: string; amount?: number } | boolean | void>;
}

interface NativeAdMobBridge {
  initialize?: (configJson: string) => void;
  showBanner?: (adUnitId: string, nonPersonalized: boolean) => void;
  hideBanner?: () => void;
  showInterstitial?: (adUnitId: string, nonPersonalized: boolean) => Promise<boolean> | boolean;
  showRewarded?: (
    adUnitId: string,
    nonPersonalized: boolean
  ) => Promise<boolean> | boolean;
}

interface WebAdBreakOptions {
  type: 'start' | 'pause' | 'next' | 'browse' | 'reward';
  name: string;
  beforeReward?: (showAdFn: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (placementInfo?: { breakStatus?: string }) => void;
}

export interface AdWindowLike {
  Capacitor?: {
    Plugins?: {
      AdMob?: CapacitorAdMobPlugin;
    };
  };
  AndroidAdMob?: NativeAdMobBridge;
  webkit?: {
    messageHandlers?: {
      admob?: {
        postMessage?: (message: unknown) => void;
      };
    };
  };
  adBreak?: (options: WebAdBreakOptions) => void;
  adConfig?: (options: Record<string, unknown>) => void;
  adsbygoogle?: unknown[];
}

export interface AdEnvLike {
  VITE_ADMOB_TEST_MODE?: string;
  VITE_ADMOB_ANDROID_APP_ID?: string;
  VITE_ADMOB_IOS_APP_ID?: string;
  VITE_ADMOB_BANNER_ID?: string;
  VITE_ADMOB_INTERSTITIAL_ID?: string;
  VITE_ADMOB_REWARDED_ID?: string;
  VITE_ADSENSE_CLIENT_ID?: string;
  VITE_ADSENSE_BANNER_SLOT?: string;
}

export const DEFAULT_INTERSTITIAL_COOLDOWN_MS = 180_000;
export const DEFAULT_INTERSTITIAL_MIN_ACTIONS = 5;

export function detectAdPlatform(userAgent?: string): AdPlatform {
  const ua =
    typeof userAgent === 'string'
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent
        : '';

  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  return 'web';
}

export function resolveAdMobConfig(
  env: AdEnvLike = {},
  platform: AdPlatform = detectAdPlatform()
): AdMobConfig {
  const unitDefaults =
    platform === 'ios' ? GOOGLE_TEST_AD_UNITS.ios : GOOGLE_TEST_AD_UNITS.android;

  const customBanner = env.VITE_ADMOB_BANNER_ID?.trim() || '';
  const customInterstitial = env.VITE_ADMOB_INTERSTITIAL_ID?.trim() || '';
  const customRewarded = env.VITE_ADMOB_REWARDED_ID?.trim() || '';
  const adSenseClientId = env.VITE_ADSENSE_CLIENT_ID?.trim() || '';
  const adSenseBannerSlot = env.VITE_ADSENSE_BANNER_SLOT?.trim() || '';

  const explicitTestFlag = env.VITE_ADMOB_TEST_MODE?.trim().toLowerCase();
  const hasAnyProdUnit = Boolean(
    DEFAULT_ADMOB_BANNER_UNIT_ID ||
      customBanner ||
      customInterstitial ||
      customRewarded ||
      adSenseClientId
  );

  // Use configured live unit IDs unless VITE_ADMOB_TEST_MODE="true" is explicitly set
  const testMode =
    explicitTestFlag === 'true' ? true : !hasAnyProdUnit;

  const customAppId =
    platform === 'ios'
      ? env.VITE_ADMOB_IOS_APP_ID?.trim() || ''
      : env.VITE_ADMOB_ANDROID_APP_ID?.trim() || '';

  return {
    platform,
    testMode,
    appId: customAppId || DEFAULT_ADMOB_APP_ID,
    bannerAdUnitId: testMode
      ? unitDefaults.banner
      : customBanner || DEFAULT_ADMOB_BANNER_UNIT_ID,
    interstitialAdUnitId: testMode
      ? unitDefaults.interstitial
      : customInterstitial || unitDefaults.interstitial,
    rewardedAdUnitId: testMode
      ? unitDefaults.rewarded
      : customRewarded || unitDefaults.rewarded,
    adSenseClientId,
    adSenseBannerSlot,
    interstitialCooldownMs: DEFAULT_INTERSTITIAL_COOLDOWN_MS,
    interstitialMinActions: DEFAULT_INTERSTITIAL_MIN_ACTIONS,
  };
}

export function detectAdProvider(
  win: AdWindowLike | null | undefined,
  config: AdMobConfig
): AdProviderKind {
  if (win?.Capacitor?.Plugins?.AdMob) {
    return 'capacitor-admob';
  }
  if (win?.AndroidAdMob || win?.webkit?.messageHandlers?.admob?.postMessage) {
    return 'native-bridge';
  }
  if (!config.testMode && typeof win?.adBreak === 'function') {
    return 'web-h5-ads';
  }
  return 'test-preview';
}

export function getBannerDisplayModeFor(
  provider: AdProviderKind,
  config: AdMobConfig
): BannerDisplayMode {
  if (provider === 'capacitor-admob' || provider === 'native-bridge') {
    return 'native';
  }
  if (!config.testMode && config.adSenseClientId && config.adSenseBannerSlot) {
    return 'adsense';
  }
  return 'test-preview';
}

export function loadAdConsent(storage?: Storage | null): AdConsentMode {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return 'personalized';
    const raw = target.getItem(AD_CONSENT_STORAGE_KEY);
    return raw === 'non-personalized' ? 'non-personalized' : 'personalized';
  } catch {
    return 'personalized';
  }
}

export function saveAdConsent(
  mode: AdConsentMode,
  storage?: Storage | null
): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return;
    target.setItem(AD_CONSENT_STORAGE_KEY, mode);
  } catch {
    // Ignore restricted storage environments
  }
}

export function createInterstitialCapState(): InterstitialCapState {
  return {
    completedActions: 0,
    lastShownAtMs: null,
  };
}

export function recordInterstitialAction(
  state: InterstitialCapState
): InterstitialCapState {
  return {
    ...state,
    completedActions: state.completedActions + 1,
  };
}

export function canShowInterstitial(
  state: InterstitialCapState,
  nowMs: number,
  config: Pick<AdMobConfig, 'interstitialCooldownMs' | 'interstitialMinActions'>
): boolean {
  if (state.completedActions < config.interstitialMinActions) {
    return false;
  }
  if (
    state.lastShownAtMs !== null &&
    nowMs - state.lastShownAtMs < config.interstitialCooldownMs
  ) {
    return false;
  }
  return true;
}

export function recordInterstitialShown(
  _state: InterstitialCapState,
  nowMs: number
): InterstitialCapState {
  return {
    completedActions: 0,
    lastShownAtMs: nowMs,
  };
}

function readViteEnv(): AdEnvLike {
  try {
    const metaEnv = (import.meta as unknown as { env?: AdEnvLike })?.env;
    return metaEnv ?? {};
  } catch {
    return {};
  }
}

type TestAdListener = (request: TestAdRequest | null) => void;

export class AdMobController {
  private config: AdMobConfig;
  private consent: AdConsentMode;
  private capState: InterstitialCapState = createInterstitialCapState();
  private initialized = false;
  private scriptInjected = false;
  private activeTestAd: TestAdRequest | null = null;
  private activeTestResolver: ((completed: boolean) => void) | null = null;
  private listeners = new Set<TestAdListener>();
  private requestCounter = 0;

  private readonly getWindow: () => AdWindowLike | null;
  private readonly checkOnline: () => boolean;
  private readonly now: () => number;
  private readonly storage?: Storage | null;

  constructor(options?: {
    env?: AdEnvLike;
    platform?: AdPlatform;
    getWindow?: () => AdWindowLike | null;
    checkOnline?: () => boolean;
    now?: () => number;
    storage?: Storage | null;
  }) {
    this.config = resolveAdMobConfig(options?.env ?? readViteEnv(), options?.platform);
    this.storage = options?.storage;
    this.consent = loadAdConsent(this.storage);
    this.getWindow =
      options?.getWindow ??
      (() => (typeof window !== 'undefined' ? (window as unknown as AdWindowLike) : null));
    this.checkOnline = options?.checkOnline ?? isDeviceOnline;
    this.now = options?.now ?? (() => Date.now());
  }

  getConfig(): AdMobConfig {
    return this.config;
  }

  getProvider(): AdProviderKind {
    return detectAdProvider(this.getWindow(), this.config);
  }

  getBannerDisplayMode(): BannerDisplayMode {
    return getBannerDisplayModeFor(this.getProvider(), this.config);
  }

  getConsent(): AdConsentMode {
    return this.consent;
  }

  setConsent(mode: AdConsentMode): void {
    this.consent = mode;
    saveAdConsent(mode, this.storage);
    const win = this.getWindow();
    if (win?.adConfig) {
      try {
        win.adConfig({ preloadAdBreaks: 'on' });
      } catch {
        // Ignore third-party adConfig errors
      }
    }
  }

  getActiveTestAd(): TestAdRequest | null {
    return this.activeTestAd;
  }

  subscribeTestAd(listener: TestAdListener): () => void {
    this.listeners.add(listener);
    listener(this.activeTestAd);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener(this.activeTestAd);
    }
  }

  resolveActiveTestAd(completed: boolean): void {
    const resolver = this.activeTestResolver;
    this.activeTestAd = null;
    this.activeTestResolver = null;
    this.notifyListeners();
    if (resolver) {
      resolver(completed);
    }
  }

  async initialize(): Promise<AdProviderKind> {
    const win = this.getWindow();
    const provider = this.getProvider();

    if (this.initialized) {
      return provider;
    }
    this.initialized = true;

    try {
      if (provider === 'capacitor-admob' && win?.Capacitor?.Plugins?.AdMob?.initialize) {
        await win.Capacitor.Plugins.AdMob.initialize({
          initializeForTesting: this.config.testMode,
          requestTrackingAuthorization: this.config.platform === 'ios',
        });
      } else if (provider === 'native-bridge') {
        if (win?.AndroidAdMob?.initialize) {
          win.AndroidAdMob.initialize(
            JSON.stringify({
              appId: this.config.appId,
              testMode: this.config.testMode,
              nonPersonalized: this.consent === 'non-personalized',
            })
          );
        } else if (win?.webkit?.messageHandlers?.admob?.postMessage) {
          win.webkit.messageHandlers.admob.postMessage({
            action: 'initialize',
            appId: this.config.appId,
            testMode: this.config.testMode,
            nonPersonalized: this.consent === 'non-personalized',
          });
        }
      } else if (
        !this.config.testMode &&
        this.config.adSenseClientId &&
        typeof document !== 'undefined' &&
        !this.scriptInjected
      ) {
        this.injectAdSenseScript(this.config.adSenseClientId);
      }
    } catch {
      // Ad SDK failures must never break gameplay
    }

    return provider;
  }

  private injectAdSenseScript(clientId: string): void {
    if (this.scriptInjected || typeof document === 'undefined') return;
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-admob-web-sdk="true"]'
    );
    if (existing) {
      this.scriptInjected = true;
      return;
    }
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.admobWebSdk = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      clientId
    )}`;
    document.head.appendChild(script);
    this.scriptInjected = true;
  }

  async showBanner(): Promise<void> {
    if (!this.checkOnline()) return;
    const win = this.getWindow();
    const provider = this.getProvider();
    const npa = this.consent === 'non-personalized';

    try {
      if (provider === 'capacitor-admob' && win?.Capacitor?.Plugins?.AdMob?.showBanner) {
        await win.Capacitor.Plugins.AdMob.showBanner({
          adId: this.config.bannerAdUnitId,
          adSize: 'ADAPTIVE_BANNER',
          position: 'BOTTOM_CENTER',
          margin: 0,
          isTesting: this.config.testMode,
          npa,
        });
      } else if (provider === 'native-bridge') {
        if (win?.AndroidAdMob?.showBanner) {
          win.AndroidAdMob.showBanner(this.config.bannerAdUnitId, npa);
        } else if (win?.webkit?.messageHandlers?.admob?.postMessage) {
          win.webkit.messageHandlers.admob.postMessage({
            action: 'showBanner',
            adUnitId: this.config.bannerAdUnitId,
            nonPersonalized: npa,
          });
        }
      }
    } catch {
      // Never block gameplay on banner errors
    }
  }

  async hideBanner(): Promise<void> {
    const win = this.getWindow();
    const provider = this.getProvider();

    try {
      if (provider === 'capacitor-admob' && win?.Capacitor?.Plugins?.AdMob?.hideBanner) {
        await win.Capacitor.Plugins.AdMob.hideBanner();
      } else if (provider === 'native-bridge') {
        if (win?.AndroidAdMob?.hideBanner) {
          win.AndroidAdMob.hideBanner();
        } else if (win?.webkit?.messageHandlers?.admob?.postMessage) {
          win.webkit.messageHandlers.admob.postMessage({ action: 'hideBanner' });
        }
      }
    } catch {
      // Ignore hide errors
    }
  }

  recordGameplayAction(): InterstitialCapState {
    this.capState = recordInterstitialAction(this.capState);
    return this.capState;
  }

  getInterstitialCapState(): InterstitialCapState {
    return this.capState;
  }

  async maybeShowInterstitial(placementReason: string): Promise<InterstitialAdResult> {
    const provider = this.getProvider();
    const adUnitId = this.config.interstitialAdUnitId;

    if (!this.checkOnline()) {
      return { shown: false, provider, adUnitId, reason: 'offline' };
    }

    const nowMs = this.now();
    if (!canShowInterstitial(this.capState, nowMs, this.config)) {
      return { shown: false, provider, adUnitId, reason: 'frequency_capped' };
    }

    if (this.activeTestAd) {
      return { shown: false, provider, adUnitId, reason: 'unavailable' };
    }

    const win = this.getWindow();
    const npa = this.consent === 'non-personalized';

    try {
      if (
        provider === 'capacitor-admob' &&
        win?.Capacitor?.Plugins?.AdMob?.prepareInterstitial &&
        win.Capacitor.Plugins.AdMob.showInterstitial
      ) {
        await win.Capacitor.Plugins.AdMob.prepareInterstitial({
          adId: adUnitId,
          isTesting: this.config.testMode,
          npa,
        });
        await win.Capacitor.Plugins.AdMob.showInterstitial();
        this.capState = recordInterstitialShown(this.capState, this.now());
        return { shown: true, provider, adUnitId, reason: 'shown' };
      }

      if (provider === 'native-bridge' && win?.AndroidAdMob?.showInterstitial) {
        const displayed = Boolean(await win.AndroidAdMob.showInterstitial(adUnitId, npa));
        if (displayed) {
          this.capState = recordInterstitialShown(this.capState, this.now());
          return { shown: true, provider, adUnitId, reason: 'shown' };
        }
        return { shown: false, provider, adUnitId, reason: 'unavailable' };
      }

      if (provider === 'web-h5-ads' && win?.adBreak) {
        const shown = await new Promise<boolean>((resolve) => {
          win.adBreak?.({
            type: 'next',
            name: placementReason,
            adBreakDone: (info) => {
              resolve(info?.breakStatus === 'viewed' || info?.breakStatus === 'dismissed');
            },
          });
        });
        if (shown) {
          this.capState = recordInterstitialShown(this.capState, this.now());
          return { shown: true, provider, adUnitId, reason: 'shown' };
        }
        return { shown: false, provider, adUnitId, reason: 'unavailable' };
      }

      // Interactive Google AdMob Test Ad preview in browser
      const completed = await this.openTestAdOverlay({
        format: 'interstitial',
        adUnitId,
        placementReason,
        durationSec: 3,
      });
      if (completed) {
        this.capState = recordInterstitialShown(this.capState, this.now());
        return { shown: true, provider, adUnitId, reason: 'shown' };
      }
      return { shown: false, provider, adUnitId, reason: 'unavailable' };
    } catch {
      return { shown: false, provider, adUnitId, reason: 'unavailable' };
    }
  }

  async showRewardedAd(
    placementReason: string,
    rewardLabel: string
  ): Promise<RewardedAdResult> {
    const provider = this.getProvider();
    const adUnitId = this.config.rewardedAdUnitId;

    if (!this.checkOnline()) {
      return { rewarded: false, provider, adUnitId, reason: 'offline' };
    }

    if (this.activeTestAd) {
      return { rewarded: false, provider, adUnitId, reason: 'unavailable' };
    }

    const win = this.getWindow();
    const npa = this.consent === 'non-personalized';

    try {
      if (
        provider === 'capacitor-admob' &&
        win?.Capacitor?.Plugins?.AdMob?.prepareRewardVideoAd &&
        win.Capacitor.Plugins.AdMob.showRewardVideoAd
      ) {
        await win.Capacitor.Plugins.AdMob.prepareRewardVideoAd({
          adId: adUnitId,
          isTesting: this.config.testMode,
          npa,
        });
        const reward = await win.Capacitor.Plugins.AdMob.showRewardVideoAd();
        const earned =
          reward === true ||
          (typeof reward === 'object' &&
            reward !== null &&
            typeof reward.amount === 'number' &&
            reward.amount > 0);
        return {
          rewarded: earned,
          provider,
          adUnitId,
          reason: earned ? 'completed' : 'dismissed_early',
        };
      }

      if (provider === 'native-bridge' && win?.AndroidAdMob?.showRewarded) {
        const earned = Boolean(await win.AndroidAdMob.showRewarded(adUnitId, npa));
        return {
          rewarded: earned,
          provider,
          adUnitId,
          reason: earned ? 'completed' : 'dismissed_early',
        };
      }

      if (provider === 'web-h5-ads' && win?.adBreak) {
        const earned = await new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (value: boolean) => {
            if (!settled) {
              settled = true;
              resolve(value);
            }
          };
          win.adBreak?.({
            type: 'reward',
            name: placementReason,
            beforeReward: (showAdFn) => showAdFn(),
            adViewed: () => finish(true),
            adDismissed: () => finish(false),
            adBreakDone: (info) => {
              if (!settled) {
                finish(info?.breakStatus === 'viewed');
              }
            },
          });
        });
        return {
          rewarded: earned,
          provider,
          adUnitId,
          reason: earned ? 'completed' : 'dismissed_early',
        };
      }

      // Interactive Google AdMob Test Ad preview in browser
      const earned = await this.openTestAdOverlay({
        format: 'rewarded',
        adUnitId,
        rewardLabel,
        placementReason,
        durationSec: 4,
      });
      return {
        rewarded: earned,
        provider,
        adUnitId,
        reason: earned ? 'completed' : 'dismissed_early',
      };
    } catch {
      return { rewarded: false, provider, adUnitId, reason: 'unavailable' };
    }
  }

  private openTestAdOverlay(params: {
    format: 'interstitial' | 'rewarded';
    adUnitId: string;
    rewardLabel?: string;
    placementReason: string;
    durationSec: number;
  }): Promise<boolean> {
    this.requestCounter += 1;
    const request: TestAdRequest = {
      id: `admob-test-${this.requestCounter}`,
      format: params.format,
      adUnitId: params.adUnitId,
      rewardLabel: params.rewardLabel,
      placementReason: params.placementReason,
      durationSec: params.durationSec,
      consent: this.consent,
    };

    return new Promise<boolean>((resolve) => {
      this.activeTestAd = request;
      this.activeTestResolver = resolve;
      this.notifyListeners();
    });
  }
}

export const adMobService = new AdMobController();
