import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AD_CONSENT_STORAGE_KEY,
  AdMobController,
  canShowInterstitial,
  createInterstitialCapState,
  DEFAULT_ADMOB_APP_ID,
  DEFAULT_ADMOB_BANNER_UNIT_ID,
  detectAdPlatform,
  detectAdProvider,
  getBannerDisplayModeFor,
  GOOGLE_TEST_AD_UNITS,
  loadAdConsent,
  recordInterstitialAction,
  recordInterstitialShown,
  resolveAdMobConfig,
  saveAdConsent,
  type AdWindowLike,
} from './adMobService';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

test('detectAdPlatform identifies Android, iOS, and Web user agents accurately', () => {
  assert.equal(
    detectAdPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'),
    'android'
  );
  assert.equal(
    detectAdPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'),
    'ios'
  );
  assert.equal(
    detectAdPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'),
    'web'
  );
});

test('resolveAdMobConfig activates configured App ID and Banner Ad Unit ID by default and honors test mode and env overrides', () => {
  const androidDefault = resolveAdMobConfig({}, 'android');
  assert.equal(androidDefault.testMode, false);
  assert.equal(androidDefault.appId, DEFAULT_ADMOB_APP_ID);
  assert.equal(androidDefault.bannerAdUnitId, DEFAULT_ADMOB_BANNER_UNIT_ID);
  assert.equal(androidDefault.interstitialAdUnitId, GOOGLE_TEST_AD_UNITS.android.interstitial);
  assert.equal(androidDefault.rewardedAdUnitId, GOOGLE_TEST_AD_UNITS.android.rewarded);

  const iosTest = resolveAdMobConfig({ VITE_ADMOB_TEST_MODE: 'true' }, 'ios');
  assert.equal(iosTest.testMode, true);
  assert.equal(iosTest.bannerAdUnitId, GOOGLE_TEST_AD_UNITS.ios.banner);
  assert.equal(iosTest.rewardedAdUnitId, GOOGLE_TEST_AD_UNITS.ios.rewarded);

  // Explicit testMode=false resolves configured default live Banner Ad Unit ID
  const prodDefault = resolveAdMobConfig({ VITE_ADMOB_TEST_MODE: 'false' }, 'android');
  assert.equal(prodDefault.testMode, false);
  assert.equal(prodDefault.appId, DEFAULT_ADMOB_APP_ID);
  assert.equal(prodDefault.bannerAdUnitId, DEFAULT_ADMOB_BANNER_UNIT_ID);
  assert.equal(prodDefault.interstitialAdUnitId, GOOGLE_TEST_AD_UNITS.android.interstitial);
  assert.equal(prodDefault.rewardedAdUnitId, GOOGLE_TEST_AD_UNITS.android.rewarded);

  // Explicit testMode=false with live IDs uses production unit IDs
  const liveProd = resolveAdMobConfig(
    {
      VITE_ADMOB_TEST_MODE: 'false',
      VITE_ADMOB_ANDROID_APP_ID: 'ca-app-pub-1111111111111111~2222222222',
      VITE_ADMOB_BANNER_ID: 'ca-app-pub-1111111111111111/3333333333',
      VITE_ADMOB_INTERSTITIAL_ID: 'ca-app-pub-1111111111111111/4444444444',
      VITE_ADMOB_REWARDED_ID: 'ca-app-pub-1111111111111111/5555555555',
      VITE_ADSENSE_CLIENT_ID: 'ca-pub-1111111111111111',
      VITE_ADSENSE_BANNER_SLOT: '9876543210',
    },
    'android'
  );
  assert.equal(liveProd.testMode, false);
  assert.equal(liveProd.appId, 'ca-app-pub-1111111111111111~2222222222');
  assert.equal(liveProd.bannerAdUnitId, 'ca-app-pub-1111111111111111/3333333333');
  assert.equal(liveProd.interstitialAdUnitId, 'ca-app-pub-1111111111111111/4444444444');
  assert.equal(liveProd.rewardedAdUnitId, 'ca-app-pub-1111111111111111/5555555555');
  assert.equal(getBannerDisplayModeFor('web-h5-ads', liveProd), 'adsense');
});

test('detectAdProvider prioritizes Capacitor AdMob, then native bridges, then web H5 ads, then test preview', () => {
  const liveCfg = resolveAdMobConfig(
    { VITE_ADMOB_TEST_MODE: 'false', VITE_ADSENSE_CLIENT_ID: 'ca-pub-1234' },
    'web'
  );

  const capWin: AdWindowLike = { Capacitor: { Plugins: { AdMob: {} } } };
  assert.equal(detectAdProvider(capWin, liveCfg), 'capacitor-admob');
  assert.equal(getBannerDisplayModeFor('capacitor-admob', liveCfg), 'native');

  const androidWin: AdWindowLike = { AndroidAdMob: {} };
  assert.equal(detectAdProvider(androidWin, liveCfg), 'native-bridge');

  const h5Win: AdWindowLike = { adBreak: () => {} };
  assert.equal(detectAdProvider(h5Win, liveCfg), 'web-h5-ads');

  const testCfg = resolveAdMobConfig({ VITE_ADMOB_TEST_MODE: 'true' }, 'web');
  assert.equal(detectAdProvider(h5Win, testCfg), 'test-preview');
  assert.equal(detectAdProvider({}, testCfg), 'test-preview');
});

test('loadAdConsent and saveAdConsent persist valid consent preferences cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(loadAdConsent(storage), 'personalized');

  saveAdConsent('non-personalized', storage);
  assert.equal(storage.getItem(AD_CONSENT_STORAGE_KEY), 'non-personalized');
  assert.equal(loadAdConsent(storage), 'non-personalized');

  storage.setItem(AD_CONSENT_STORAGE_KEY, 'corrupted-value');
  assert.equal(loadAdConsent(storage), 'personalized');
});

test('interstitial frequency capping enforces both minimum gameplay actions and cooldown duration', () => {
  const cfg = { interstitialMinActions: 5, interstitialCooldownMs: 180_000 };
  let state = createInterstitialCapState();

  for (let i = 0; i < 4; i++) {
    state = recordInterstitialAction(state);
    assert.equal(canShowInterstitial(state, 1_000_000, cfg), false);
  }

  state = recordInterstitialAction(state);
  assert.equal(canShowInterstitial(state, 1_000_000, cfg), true);

  state = recordInterstitialShown(state, 1_000_000);
  assert.equal(state.completedActions, 0);
  assert.equal(canShowInterstitial(state, 1_050_000, cfg), false);

  // Even with 5 more actions, cooldown blocks until 180s elapses
  for (let i = 0; i < 5; i++) {
    state = recordInterstitialAction(state);
  }
  assert.equal(canShowInterstitial(state, 1_179_999, cfg), false);
  assert.equal(canShowInterstitial(state, 1_180_000, cfg), true);
});

test('AdMobController handles offline rejection, test-preview rewarded completion vs early dismiss, and Capacitor delegation', async () => {
  const storage = createMemoryStorage();

  // 1. Offline rewarded ad returns offline reason immediately
  const offlineController = new AdMobController({
    env: {},
    platform: 'web',
    getWindow: () => ({}),
    checkOnline: () => false,
    storage,
  });
  const offlineRes = await offlineController.showRewardedAd('daily_hint', 'Unlock Hint');
  assert.equal(offlineRes.rewarded, false);
  assert.equal(offlineRes.reason, 'offline');

  // 2. Online test preview: early dismiss yields rewarded=false, completion yields rewarded=true
  let nowMs = 500_000;
  const previewController = new AdMobController({
    env: {},
    platform: 'web',
    getWindow: () => ({}),
    checkOnline: () => true,
    now: () => nowMs,
    storage,
  });

  const seenRequests: string[] = [];
  const unsubscribe = previewController.subscribeTestAd((req) => {
    if (req) seenRequests.push(req.format);
  });

  const earlyPromise = previewController.showRewardedAd('daily_hint', 'Unlock Hint');
  assert.equal(previewController.getActiveTestAd()?.format, 'rewarded');
  previewController.resolveActiveTestAd(false);
  const earlyRes = await earlyPromise;
  assert.equal(earlyRes.rewarded, false);
  assert.equal(earlyRes.reason, 'dismissed_early');

  const completePromise = previewController.showRewardedAd('word_chain_skip', 'Skip Letter');
  previewController.resolveActiveTestAd(true);
  const completeRes = await completePromise;
  assert.equal(completeRes.rewarded, true);
  assert.equal(completeRes.reason, 'completed');

  // Interstitial respects frequency cap
  const capped = await previewController.maybeShowInterstitial('pack_switch');
  assert.equal(capped.shown, false);
  assert.equal(capped.reason, 'frequency_capped');

  for (let i = 0; i < 5; i++) {
    previewController.recordGameplayAction();
  }
  const interPromise = previewController.maybeShowInterstitial('pack_switch');
  assert.equal(previewController.getActiveTestAd()?.format, 'interstitial');
  previewController.resolveActiveTestAd(true);
  const interRes = await interPromise;
  assert.equal(interRes.shown, true);
  assert.equal(interRes.reason, 'shown');
  assert.deepEqual(seenRequests, ['rewarded', 'rewarded', 'interstitial']);
  unsubscribe();

  // 3. Capacitor AdMob native plugin delegation
  const capCalls: string[] = [];
  const capController = new AdMobController({
    env: {},
    platform: 'android',
    getWindow: () => ({
      Capacitor: {
        Plugins: {
          AdMob: {
            initialize: async () => {
              capCalls.push('init');
            },
            showBanner: async () => {
              capCalls.push('showBanner');
            },
            prepareRewardVideoAd: async () => {
              capCalls.push('prepareReward');
            },
            showRewardVideoAd: async () => {
              capCalls.push('showReward');
              return { type: 'hint', amount: 1 };
            },
          },
        },
      },
    }),
    checkOnline: () => true,
    storage,
  });

  assert.equal(await capController.initialize(), 'capacitor-admob');
  await capController.showBanner();
  const capReward = await capController.showRewardedAd('daily_hint', 'Unlock Hint');
  assert.equal(capReward.rewarded, true);
  assert.equal(capReward.provider, 'capacitor-admob');
  assert.deepEqual(capCalls, ['init', 'showBanner', 'prepareReward', 'showReward']);
});
