import { test, expect } from '../fixtures/test-base';

test('changes the language of the settings and navigation without reloading', async ({
  page,
  settingsPage,
  setupCleanState,
}) => {
  await setupCleanState();
  await settingsPage.navigateTo('settings');
  const navigation = page.getByRole('navigation');
  await expect(navigation.getByRole('button', { name: 'History' })).toBeVisible();

  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('option', { name: 'Russian' }).click();
  await expect(navigation.getByRole('button', { name: 'История' })).toBeVisible();

  await page.getByRole('button', { name: 'Русский' }).click();
  await page.getByRole('option', { name: 'Английский' }).click();
  await expect(navigation.getByRole('button', { name: 'History' })).toBeVisible();
});
