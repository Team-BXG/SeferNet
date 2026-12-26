import fs from 'fs';
import path from 'path';
import { expect, Page, test } from '@playwright/test';

const CREDS_PATH = path.resolve(__dirname, '..', '..', 'DEV_CREDENTIALS.local.txt');

const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC';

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

function createTempPng(name: string): string {
  const outDir = path.resolve(__dirname, '.tmp');
  fs.mkdirSync(outDir, { recursive: true });
  const filePath = path.join(outDir, name);
  fs.writeFileSync(filePath, Buffer.from(VALID_PNG_BASE64, 'base64'));
  return filePath;
}

async function loginAs(page: Page, email: string, password: string) {
  await page.goto('/');
  const signInBtn = page.getByText('Sign In', { exact: true }).first();
  await expect(signInBtn).toBeVisible();
  await signInBtn.click();
  await page.getByPlaceholder('e.g., dawit@sefernet.et or +251911000004').fill(email);
  await page.getByPlaceholder('Enter your password').fill(password);
  await page.getByText('Sign In', { exact: true }).last().click();
}

async function logoutFromTabs(page: Page) {
  await page.getByLabel('Profile', { exact: true }).click();
  await page.getByText('Log Out', { exact: true }).click();
  await expect(page.getByText('Your Digital Neighborhood Center')).toBeVisible();
}

async function uploadPhotoInVisibleModal(page: Page, pngPath: string) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByText('Select & Upload Photo', { exact: true }).last().click(),
  ]);
  await chooser.setFiles(pngPath);
  await expect(page.getByText('Replace', { exact: true }).last()).toBeVisible({ timeout: 15_000 });
}

test.describe('SeferNet End-to-End Cross-Role Browser Verification', () => {
  test('Guest, Unverified, Admin, Coordinator, Moderator, Resident & Image Upload workflows', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const creds = loadDemoCreds();
    const samplePng = createTempPng('e2e-photo.png');

    // 1. GUEST: Welcome screen, invalid login error handling, & guest registration -> UNVERIFIED
    await page.goto('/');
    await expect(page.getByText('Your Digital Neighborhood Center')).toBeVisible();
    await page.getByText('Sign In', { exact: true }).first().click();
    await page.getByPlaceholder('e.g., dawit@sefernet.et or +251911000004').fill('dawit@sefernet.et');
    await page.getByPlaceholder('Enter your password').fill('WrongPass123!');
    await page.getByText('Sign In', { exact: true }).last().click();
    await expect(page.getByText('Invalid credentials.')).toBeVisible();

    // Register a new guest user and confirm they start unverified
    await page.getByText('Create new account', { exact: true }).click();
    const uniqueEmail = `guest_e2e_${Date.now()}@sefernet.et`;
    await page.getByPlaceholder('e.g., Abebe Kebede').fill('Guest E2E Neighbor');
    await page.getByPlaceholder('name@example.com').fill(uniqueEmail);
    await page.getByPlaceholder('Create a strong password').fill('GuestPass123!');
    await page.getByPlaceholder('Repeat password').fill('GuestPass123!');
    await page.getByText('Register Account', { exact: true }).click();
    await expect(page.getByText('Neighborhood Verification Required (BR-003)')).toBeVisible();
    await page.getByText('Log Out', { exact: true }).click();
    await expect(page.getByText('Your Digital Neighborhood Center')).toBeVisible();

    // 2. REGISTERED / UNVERIFIED USER: newuser@sefernet.et sees pending state & cannot access resident tabs
    await loginAs(page, creds['newuser@sefernet.et'].login, creds['newuser@sefernet.et'].password);
    await expect(page.getByText('Neighborhood Verification Required (BR-003)')).toBeVisible();
    await expect(page.getByText('Pending').first()).toBeVisible();
    await page.getByText('Log Out', { exact: true }).click();
    await expect(page.getByText('Your Digital Neighborhood Center')).toBeVisible();

    // 3. WORKFLOW A & B: Admin approves newuser@sefernet.et -> newuser logs in with Resident access
    await loginAs(page, creds['admin@sefernet.et'].login, creds['admin@sefernet.et'].password);
    await expect(page.getByText('Kebele 14').first()).toBeVisible();
    await page.getByLabel('Profile', { exact: true }).click();
    await page.getByText('Open Neighborhood Admin Console', { exact: true }).click();
    await expect(page.getByText('Mekdes Alemu (Unverified)')).toBeVisible();
    await page.getByText('Manage Membership & Role', { exact: true }).first().click();
    await page
      .getByPlaceholder('e.g., Verified Kebele 14 residency / Appointed Edir coordinator')
      .fill('Approved via E2E verification');
    await page.getByText('Approve', { exact: true }).click();
    await expect(page.getByText('Mekdes Alemu (Unverified)')).toHaveCount(0);

    // WORKFLOW L: Admin publishes official Kebele announcement
    await page.getByText('Official Notice', { exact: true }).click();
    await page.getByPlaceholder('e.g., Water Pumping Schedule — Zone A & B').fill('E2E Official Water Tank Maintenance');
    await page
      .getByPlaceholder('Write authoritative neighborhood instructions...')
      .fill('Official Kebele 14 notice: Zone B water tank cleaning runs 2 PM to 4 PM.');
    await page.getByText('Publish Official Notice', { exact: true }).click();
    await expect(page.getByText('Official Kebele announcement published and residents notified.')).toBeVisible();
    await page.getByText('Close', { exact: true }).click();
    await page.getByText('Log Out', { exact: true }).click();
    await expect(page.getByText('Your Digital Neighborhood Center')).toBeVisible();

    // Verify B: Previously unverified user logs in and receives verified Resident access
    await loginAs(page, creds['newuser@sefernet.et'].login, creds['newuser@sefernet.et'].password);
    await expect(page.getByText('Neighborhood Services')).toBeVisible();
    await expect(page.getByText('E2E Official Water Tank Maintenance').first()).toBeVisible();
    await logoutFromTabs(page);

    // 4. WORKFLOW C, D & E: Coordinator publishes Edir notice -> Resident responds -> Coordinator views response
    await loginAs(page, creds['coordinator@sefernet.et'].login, creds['coordinator@sefernet.et'].password);
    await page.getByLabel('Edir and Hub', { exact: true }).click();
    await page.getByText('Coordinator Workspace', { exact: true }).click();
    await page.getByText('+ Edir Notice', { exact: true }).click();
    await page.getByPlaceholder('Clear community notice title').fill('E2E Selam Edir Tent Setup');
    await page.getByPlaceholder('e.g., Block 5 Compound / Edir Hall').fill('Kebele 14 Edir Hall');
    await page
      .getByPlaceholder('Share respectful, accurate details...')
      .fill('Coordinating neighborhood hospitality volunteers and seating setup.');
    await page.getByText('Publish Notice', { exact: true }).click();
    await expect(page.getByText('E2E Selam Edir Tent Setup').last()).toBeVisible();
    await logoutFromTabs(page);

    // Resident views & responds to Edir notice
    await loginAs(page, creds['dawit@sefernet.et'].login, creds['dawit@sefernet.et'].password);
    await page.getByLabel('Edir and Hub', { exact: true }).click();
    await expect(page.getByText('E2E Selam Edir Tent Setup').last()).toBeVisible();
    await page.getByText('Participate', { exact: true }).first().click();
    await expect(page.getByText('Participating ✓').first()).toBeVisible();
    await logoutFromTabs(page);

    // Coordinator verifies response list
    await loginAs(page, creds['coordinator@sefernet.et'].login, creds['coordinator@sefernet.et'].password);
    await page.getByLabel('Edir and Hub', { exact: true }).click();
    await page.getByText('Responses', { exact: true }).first().click();
    await expect(page.getByText('Dawit Belay').last()).toBeVisible();
    await page.getByLabel('Close modal', { exact: true }).last().click();
    await logoutFromTabs(page);

    // 5. WORKFLOW F, G & H: Resident submits Safety Report with image -> Moderator verifies -> Resident sees VERIFIED
    await loginAs(page, creds['dawit@sefernet.et'].login, creds['dawit@sefernet.et'].password);
    await page.getByLabel('Submit neighborhood safety alert', { exact: true }).click();
    await page.getByPlaceholder('e.g., Open drainage cover near Block 2 pharmacy').fill('E2E Open Trench Near School');
    await page.getByPlaceholder('e.g., Near Kebele 14 Elementary School Gate').fill('Elementary School Gate');
    await page
      .getByPlaceholder('Describe what neighbors should watch out for...')
      .fill('Deep unmarked trench across pedestrian crossing.');
    await uploadPhotoInVisibleModal(page, samplePng);
    await page.getByText('Submit Alert (Unverified)', { exact: true }).click();

    await page.getByLabel('Services and Search', { exact: true }).click();
    await page.getByTestId('explore-tab-safety').click();
    await expect(page.getByText('E2E Open Trench Near School').last()).toBeVisible();
    await logoutFromTabs(page);

    // Moderator reviews & verifies
    await loginAs(page, creds['moderator@sefernet.et'].login, creds['moderator@sefernet.et'].password);
    await page.getByLabel('Profile', { exact: true }).click();
    await page.getByText('Open Moderator Console', { exact: true }).click();
    await expect(page.getByText('E2E Open Trench Near School').last()).toBeVisible();
    await page.getByText('Review / Update Status', { exact: true }).first().click();
    await page
      .getByPlaceholder('Document verification findings or resolution note...')
      .fill('Verified by Kebele patrol E2E');
    await page.getByText('Verify Alert (VERIFIED)', { exact: true }).click();
    await page.getByText('Audit History', { exact: true }).click();
    await expect(page.getByText('SAFETY_REPORT_REVIEWED').first()).toBeVisible();
    await page.getByText('Close', { exact: true }).click();
    await page.getByText('Log Out', { exact: true }).click();
    await expect(page.getByText('Your Digital Neighborhood Center')).toBeVisible();

    // Resident sees updated VERIFIED status
    await loginAs(page, creds['dawit@sefernet.et'].login, creds['dawit@sefernet.et'].password);
    await page.getByLabel('Services and Search', { exact: true }).click();
    await page.getByTestId('explore-tab-safety').click();
    await expect(page.getByText('Moderator Note: Verified by Kebele patrol E2E').last()).toBeVisible();
    await logoutFromTabs(page);

    // 6. WORKFLOW I, J & K: Seller posts listing with photo -> Buyer contacts seller -> Exchange messages
    await loginAs(page, creds['tigist@sefernet.et'].login, creds['tigist@sefernet.et'].password);
    await page.getByLabel('Services and Search', { exact: true }).click();
    await page.getByText('+ Post Listing', { exact: true }).click();
    await page.getByPlaceholder('e.g., Fresh Honey from Gojjam (1 kg)').fill('E2E Fresh Tef Injera Pack');
    await page.getByPlaceholder('e.g., 950').fill('450');
    await page.getByPlaceholder('e.g., Block 2 near Bakery').fill('Block 2 Bakery');
    await page.getByPlaceholder('Condition, availability, details...').fill('Freshly baked pure white tef injera pack.');
    await uploadPhotoInVisibleModal(page, samplePng);
    await page.getByText('Publish Listing', { exact: true }).click();
    await expect(page.getByText('E2E Fresh Tef Injera Pack').last()).toBeVisible();
    await logoutFromTabs(page);

    // Buyer discovers, opens, contacts seller, and sends message
    await loginAs(page, creds['dawit@sefernet.et'].login, creds['dawit@sefernet.et'].password);
    await page.getByLabel('Services and Search', { exact: true }).click();
    await page.getByText('E2E Fresh Tef Injera Pack', { exact: true }).first().click();
    await page.getByText('Message Seller', { exact: true }).click();
    await expect(page.getByText('Chat with Tigist Gebre').last()).toBeVisible();
    await page.getByPlaceholder('Write a message...').fill('Hello Tigist, can I pick up 2 packs at 5 PM?');
    await page.getByText('Send', { exact: true }).click();
    await expect(page.getByText('Hello Tigist, can I pick up 2 packs at 5 PM?').last()).toBeVisible();
    await page.getByLabel('Close modal', { exact: true }).last().click();
    await expect(page.getByText('Chat with Tigist Gebre')).toHaveCount(0);

    // Explicitly verify returning to Marketplace does not reopen chat modal or intercept clicks
    await page.getByLabel('Services and Search', { exact: true }).click();
    await page.getByTestId('explore-tab-marketplace').click();
    await expect(page.getByText('Chat with Tigist Gebre')).toHaveCount(0);
    await expect(page.getByText('E2E Fresh Tef Injera Pack').first()).toBeVisible();

    // Also test Notifications, SeferNet AI, Post Create/Edit/Delete, Profile Photo & Language switch
    await page.getByLabel('Home', { exact: true }).click();
    await page.getByLabel('Open notifications', { exact: true }).first().click();
    await expect(page.getByText('Official Notice: E2E Official Water Tank Maintenance').last()).toBeVisible();
    await page.getByLabel('Close modal', { exact: true }).last().click();
    await expect(page.getByText('Notifications', { exact: true })).toHaveCount(0);

    await page.getByText('SeferNet AI', { exact: true }).click();
    await page.getByText('Is there water today?', { exact: true }).last().click();
    await expect(page.getByText('Cited Neighborhood Records:').last()).toBeVisible();
    await page.getByLabel('Close modal', { exact: true }).last().click();

    // Post create -> edit -> delete
    await page.getByLabel('Create neighborhood update or report', { exact: true }).click();
    await page.getByText('Publish Community Update', { exact: true }).click();
    await page.getByPlaceholder('Clear summary headline').fill('E2E Temporary Feed Post');
    await page.getByPlaceholder('Share verified neighborhood details...').fill('Testing create, edit, and delete persistence.');
    await page.getByText('Publish', { exact: true }).click();
    await expect(page.getByText('E2E Temporary Feed Post').first()).toBeVisible();
    await page.getByText('E2E Temporary Feed Post').first().click();
    await page.getByText('Edit', { exact: true }).click();
    await page.getByPlaceholder('Clear summary headline').fill('E2E Edited Feed Post');
    await page.getByText('Save Changes', { exact: true }).click();
    await expect(page.getByText('E2E Edited Feed Post').first()).toBeVisible();
    await page.getByText('E2E Edited Feed Post').first().click();
    await page.getByText('Delete', { exact: true }).click();
    await expect(page.getByText('E2E Edited Feed Post')).toHaveCount(0);

    // Profile photo upload & language switch
    await page.getByLabel('Profile', { exact: true }).click();
    await page.getByText('Edit Profile', { exact: true }).click();
    await uploadPhotoInVisibleModal(page, samplePng);
    await page.getByText('Save Profile', { exact: true }).click();
    await expect(page.getByText('Profile updated.')).toBeVisible();

    await page.getByText('አማርኛ', { exact: true }).click();
    await expect(page.getByText('ቋንቋ')).toBeVisible();
    await page.getByText('English', { exact: true }).click();
    await expect(page.getByText('Language')).toBeVisible();
    await logoutFromTabs(page);

    // Seller sees Dawit's message & replies
    await loginAs(page, creds['tigist@sefernet.et'].login, creds['tigist@sefernet.et'].password);
    await page.getByLabel('Chats', { exact: true }).click();
    await page.getByTestId('chat-tab-MARKETPLACE').click();
    await page.getByText('Dawit Belay').first().click();
    await expect(page.getByText('Hello Tigist, can I pick up 2 packs at 5 PM?')).toBeVisible();
    await page.getByPlaceholder('Write a message...').fill('Yes, ready at 5 PM at Block 2 bakery!');
    await page.getByText('Send', { exact: true }).click();
    await expect(page.getByText('Yes, ready at 5 PM at Block 2 bakery!')).toBeVisible();
    await page.getByLabel('Close modal', { exact: true }).last().click();

    expect(pageErrors).toEqual([]);
  });

  test('Responsive layout check across 360px, 390px, 768px tablet, and 1366px desktop', async ({ page }) => {
    const creds = loadDemoCreds();
    const viewports = [
      { width: 360, height: 780 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1366, height: 768 },
    ];

    await loginAs(page, creds['dawit@sefernet.et'].login, creds['dawit@sefernet.et'].password);
    await expect(page.getByText('Neighborhood Services')).toBeVisible();

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      for (const tabLabel of ['Home', 'Services and Search', 'Edir and Hub', 'Chats', 'Profile']) {
        await page.getByLabel(tabLabel, { exact: true }).click();
        await page.waitForTimeout(300);
        const overflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > window.innerWidth + 1;
        });
        expect(overflow, `Horizontal overflow detected at ${vp.width}x${vp.height} on tab ${tabLabel}`).toBe(false);
      }
    }
  });
});
