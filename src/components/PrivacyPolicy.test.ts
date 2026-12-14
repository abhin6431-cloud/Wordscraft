import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivacyRoute,
  PRIVACY_POLICY_APP_TITLE,
  PRIVACY_POLICY_CONTACT_EMAIL,
  PRIVACY_POLICY_DEVELOPER_NAME,
  PRIVACY_POLICY_EFFECTIVE_DATE,
  PRIVACY_POLICY_SECTIONS,
} from './PrivacyPolicy';

test('isPrivacyRoute matches /privacy with or without trailing slash and ignores game routes', () => {
  assert.equal(isPrivacyRoute('/privacy'), true);
  assert.equal(isPrivacyRoute('/privacy/'), true);
  assert.equal(isPrivacyRoute('/PRIVACY'), true);
  assert.equal(isPrivacyRoute('/'), false);
  assert.equal(isPrivacyRoute('/play'), false);
  assert.equal(isPrivacyRoute('/privacy-other'), false);
});

test('privacy policy metadata and required zero-ads sections are populated', () => {
  assert.equal(PRIVACY_POLICY_APP_TITLE, 'Privacy Policy for WordsCraft (AI CRAFT)');
  assert.equal(PRIVACY_POLICY_EFFECTIVE_DATE, 'December 14, 2026');
  assert.equal(PRIVACY_POLICY_DEVELOPER_NAME, 'Abhinav1243');
  assert.equal(PRIVACY_POLICY_CONTACT_EMAIL, 'abhin6431@gmail.com');
  assert.equal(PRIVACY_POLICY_SECTIONS.length, 6);

  const headings = PRIVACY_POLICY_SECTIONS.map((s) => s.heading);
  assert.deepEqual(headings, [
    'Overview',
    'No Personal Data Collected',
    'Local Game Progress (localStorage)',
    'Online Word Combinations',
    'No Ads or Tracking',
    'Hosting & Distribution',
  ]);
});
