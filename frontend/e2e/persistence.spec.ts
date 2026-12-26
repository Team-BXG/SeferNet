import fs from 'fs';
import path from 'path';
import { expect, test } from '@playwright/test';

const CREDS_PATH = path.resolve(__dirname, '..', '..', 'DEV_CREDENTIALS.local.txt');

function loadDemoCreds(): Record<string, { login: string; password: string }> {
  const txt = fs.readFileSync(CREDS_PATH, 'utf-8');
  const blocks = txt.split(/Role:\s+/).slice(1);
  const map: Record<string, { login: string; password: string }> = {};
  for (const b of blocks) {
    const loginMatch = b.match(/Login:\s+(\S+)/);
    const passMatch = b.match(/Password:\s+(\S+)/);
    if (loginMatch && passMatch) {
      map[loginMatch[1]] = { login: loginMatch[1], password: passMatch[1] };
    }
  }
  return map;
}

test('PostgreSQL data persists across backend and frontend server restarts', async ({ page }) => {
  const creds = loadDemoCreds();
  await page.goto('/');
  await page.getByText('Sign In', { exact: true }).first().click();
  await page.getByPlaceholder('e.g., dawit@sefernet.et or +251911000004').fill(creds['dawit@sefernet.et'].login);
  await page.getByPlaceholder('Enter your password').fill(creds['dawit@sefernet.et'].password);
  await page.getByText('Sign In', { exact: true }).last().click();

  // Official announcement created by Admin in prior session must still load from PostgreSQL
  await expect(page.getByText('E2E Official Water Tank Maintenance').first()).toBeVisible();

  // Verified safety report with image must still load from PostgreSQL
  await page.getByLabel('Services and Search', { exact: true }).click();
  await page.getByTestId('explore-tab-safety').click();
  await expect(page.getByText('E2E Open Trench Near School').last()).toBeVisible();
  await expect(page.getByText('Moderator Note: Verified by Kebele patrol E2E').last()).toBeVisible();

  // Marketplace listing created by Tigist must still exist
  await page.getByTestId('explore-tab-marketplace').click();
  await expect(page.getByText('E2E Fresh Tef Injera Pack').last()).toBeVisible();

  // Edir notice created by Coordinator must still exist
  await page.getByLabel('Edir and Hub', { exact: true }).click();
  await expect(page.getByText('E2E Selam Edir Tent Setup').last()).toBeVisible();

  // Marketplace conversation messages must still exist
  await page.getByLabel('Chats', { exact: true }).click();
  await page.getByTestId('chat-tab-MARKETPLACE').click();
  await page.getByText('Tigist Gebre').first().click();
  await expect(page.getByText('Yes, ready at 5 PM at Block 2 bakery!').last()).toBeVisible();
});
