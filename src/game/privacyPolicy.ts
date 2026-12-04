export interface PrivacyPolicySection {
  id: string;
  heading: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
}

export const PRIVACY_POLICY_META = {
  appName: 'AI Craft & Word Chain',
  publisherName: 'AI Craft & Word Chain Developer',
  contactEmail: 'abhin6431@gmail.com',
  effectiveDate: 'December 4, 2026',
  adMobAppId: 'ca-app-pub-1864319764138801~1136084627',
  adMobPublisherId: 'pub-1864319764138801',
  standalonePath: '/privacy.html',
  appRoutePath: '/privacy',
} as const;

export const PRIVACY_POLICY_SECTIONS: readonly PrivacyPolicySection[] = [
  {
    id: 'overview',
    heading: '1. Overview & No-Account Design',
    paragraphs: [
      'AI Craft & Word Chain is designed so you can play immediately without creating an account. We do not ask for or collect your name, email address, phone number, home address, contacts, photos, or payment details inside the app.',
      'Your workshop progress—including discovered elements, recipes, daily challenge progress, Word Chain best streaks, audio mute setting, and ad privacy choice—is saved locally on your device using browser storage (localStorage).',
    ],
  },
  {
    id: 'ai-processing',
    heading: '2. AI Word Synthesis & Word Chain Processing',
    paragraphs: [
      'When you combine two uncached elements in AI Craft or submit a word in Word Chain, the app sends only the submitted game words (for example, two element nouns or your current chain word) to our server API, which forwards the stripped word prompt to the Google Gemini API to generate the next game result.',
    ],
    bullets: [
      'No personal identifiers, account tokens, device IDs, or user profiles are attached to AI word prompts.',
      'Non-personal game discoveries (element pair to resulting concept and emoji) may be cached on our server to speed up future combinations and reduce redundant AI requests.',
      'If you flag an element using the in-app Report/Hide control, it is hidden immediately on your device and any matching cached entry is removed from our server cache.',
    ],
  },
  {
    id: 'advertising',
    heading: '3. Advertising (Google AdMob & Ad Preferences)',
    paragraphs: [
      'To keep AI Craft & Word Chain free to play, the app integrates Google AdMob (Publisher ID pub-1864319764138801) on supported mobile platforms and optional Google AdSense on web.',
      'Depending on your consent choice and device settings, Google and its advertising partners may process device identifiers (such as the Android Advertising ID), approximate location derived from IP address, ad interaction events, and basic diagnostic data to deliver, personalize, limit frequency of, and measure advertisements.',
    ],
    bullets: [
      'In-App Consent Control: Switch between Personalized and Non-Personalized ads at any time using Pause → AdMob Privacy Preferences, the Ad Privacy button on the banner, or the toggle on this page.',
      'Device-Level Opt-Out: On Android, you can reset or delete your Advertising ID under Settings → Google → Ads.',
      'Google Advertising Policies: Learn more at https://policies.google.com/technologies/ads and https://policies.google.com/privacy.',
    ],
  },
  {
    id: 'local-storage-pwa',
    heading: '4. Local Storage, Cookies & Offline PWA Cache',
    paragraphs: [
      'We use local browser storage solely to remember your game saves, daily challenges, hidden elements, and ad consent preference. When installed as a Progressive Web App (PWA), a service worker caches core static app files locally so the game loads quickly and supports offline play using cached recipes.',
      'We do not use third-party analytics trackers or cross-site behavioral tracking scripts of our own.',
    ],
  },
  {
    id: 'children',
    heading: '5. Family-Friendly Filtering & Children’s Privacy',
    paragraphs: [
      'AI Craft & Word Chain enforces family-friendly word filtering on both inputs and AI outputs. We do not knowingly collect personal information from children under 13 (or the applicable age of digital consent in your region).',
      'If you are a parent or guardian and believe personal data was inadvertently shared with us, please email us and we will promptly delete it.',
    ],
  },
  {
    id: 'retention-deletion',
    heading: '6. Data Retention & How to Delete Your Data',
    paragraphs: [
      'Because gameplay progress is stored locally on your own device, you stay in complete control of it:',
    ],
    bullets: [
      'In-App Reset: Open Pause → Reset All Discoveries to wipe your local workshop saves immediately.',
      'Browser / App Storage: Clearing site data or uninstalling the app removes all locally stored progress and preferences.',
      'Server Cache: Cached word combinations contain only generic nouns/emojis and no personal data.',
    ],
  },
  {
    id: 'changes-contact',
    heading: '7. Policy Updates & Contact Us',
    paragraphs: [
      'We may update this Privacy Policy periodically as the game evolves or to stay compliant with Google Play, AdMob, and privacy regulations. The Effective Date at the top of this page reflects the latest revision.',
      'For privacy questions, Google Play Data Safety inquiries, or deletion requests, contact us at abhin6431@gmail.com.',
    ],
  },
] as const;

export function isPrivacyPolicyPath(pathname: string): boolean {
  const clean = pathname.trim().toLowerCase().replace(/\/+$/, '');
  return clean === '/privacy' || clean === '/privacy-policy';
}
