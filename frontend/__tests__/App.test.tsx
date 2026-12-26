/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { StatusBadge } from '../src/components/ui';
import { t } from '../src/i18n/translations';
import { clearSessionTokens, resolveMediaUrl, saveSessionTokens } from '../src/services/api';
import { STATUS_TONES } from '../src/theme/tokens';

test('renders Guest Welcome screen cleanly without crashing', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
    await new Promise((r) => setTimeout(r, 80));
  });
  const json = JSON.stringify(tree?.toJSON());
  expect(json).toContain('SeferNet');
  expect(json).toContain('Sign In');
  expect(json).toContain('Create Account');
  await ReactTestRenderer.act(async () => {
    tree?.unmount();
  });
});

test('StatusBadge renders explicit textual label alongside status tone', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<StatusBadge status="UNVERIFIED" />);
  });
  expect(JSON.stringify(tree?.toJSON())).toContain('Unverified');
  await ReactTestRenderer.act(async () => {
    tree?.unmount();
  });
});

test('supports English and Amharic translations and explicit status labels', () => {
  expect(t('en', 'officialNotice')).toBe('OFFICIAL KEBELE NOTICE');
  expect(t('am', 'officialNotice')).toBe('የቀበሌ ይፋዊ ማስታወቂያ');
  expect(STATUS_TONES.UNVERIFIED.label).toBe('Unverified');
  expect(STATUS_TONES.VERIFIED.label).toBe('Verified');
  expect(STATUS_TONES.SOLD.label).toBe('Sold');
});

test('resolves authorized media URLs with session token', async () => {
  await saveSessionTokens('test-jwt-123', 'test-refresh-456');
  const resolved = resolveMediaUrl('/api/v1/media/files/sample.png');
  expect(resolved).toContain('/api/v1/media/files/sample.png');
  expect(resolved).toContain('token=test-jwt-123');
  await clearSessionTokens();
});
