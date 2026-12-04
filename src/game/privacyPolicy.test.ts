import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isPrivacyPolicyPath,
  PRIVACY_POLICY_META,
  PRIVACY_POLICY_SECTIONS,
} from './privacyPolicy';

test('isPrivacyPolicyPath matches /privacy and /privacy-policy routes cleanly', () => {
  assert.equal(isPrivacyPolicyPath('/privacy'), true);
  assert.equal(isPrivacyPolicyPath('/privacy/'), true);
  assert.equal(isPrivacyPolicyPath('/privacy-policy'), true);
  assert.equal(isPrivacyPolicyPath('/PRIVACY'), true);
  assert.equal(isPrivacyPolicyPath('/'), false);
  assert.equal(isPrivacyPolicyPath('/api/combine'), false);
});

test('privacy policy includes required AdMob, Gemini, children, and contact disclosures', () => {
  assert.equal(PRIVACY_POLICY_META.appName, 'AI Craft & Word Chain');
  assert.match(PRIVACY_POLICY_META.contactEmail, /@/);
  assert.equal(PRIVACY_POLICY_META.adMobPublisherId, 'pub-1864319764138801');

  const ids = PRIVACY_POLICY_SECTIONS.map((s) => s.id);
  assert.ok(ids.includes('overview'));
  assert.ok(ids.includes('ai-processing'));
  assert.ok(ids.includes('advertising'));
  assert.ok(ids.includes('children'));
  assert.ok(ids.includes('retention-deletion'));
  assert.ok(ids.includes('changes-contact'));

  const fullText = PRIVACY_POLICY_SECTIONS.flatMap((s) => [
    s.heading,
    ...s.paragraphs,
    ...(s.bullets ?? []),
  ]).join(' ');
  assert.match(fullText, /Google AdMob/i);
  assert.match(fullText, /Gemini/i);
  assert.match(fullText, /Non-Personalized/i);
  assert.match(fullText, /abhin6431@gmail\.com/i);
});

test('standalone public/privacy.html exists and includes essential policy disclosures', () => {
  const htmlPath = path.join(process.cwd(), 'public', 'privacy.html');
  assert.equal(fs.existsSync(htmlPath), true);
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /AI Craft &amp; Word Chain/);
  assert.match(html, /pub-1864319764138801/);
  assert.match(html, /abhin6431@gmail\.com/);
  assert.match(html, /Google AdMob/);
});
