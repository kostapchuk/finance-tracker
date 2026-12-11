import { readFile } from 'node:fs/promises';
import { preview } from 'vite';

import { test, expect } from '../fixtures/test-base';
import { testAccounts, testIncomeSources } from '../fixtures/test-data';

test('edits an income offline and reads it after another offline reload', async ({
  page,
  context,
  setupCleanState,
  dbHelper,
  historyPage,
}) => {
  await setupCleanState();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const accountId = await dbHelper.seedAccount({ ...testAccounts.usdCash(), balance: 1050 });
  const incomeSourceId = await dbHelper.seedIncomeSource(testIncomeSources.salary());
  const transactionId = await dbHelper.seedTransaction({
    type: 'income',
    amount: 50,
    currency: 'USD',
    accountId,
    incomeSourceId,
    comment: 'Offline income',
  });

  await context.setOffline(true);
  await page.reload();
  await historyPage.navigateTo('history');
  await historyPage.clickTransactionByComment('Offline income');
  await page.locator('input[inputmode="decimal"]').first().fill('75');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expect.poll(() => dbHelper.getAccountBalance(accountId)).toBe(1075);

  await page.reload();
  await historyPage.navigateTo('history');
  await expect(page.getByText('Offline income')).toBeVisible();
  expect(await dbHelper.getTransaction(transactionId)).toMatchObject({ amount: 75 });
  expect(await dbHelper.getAccountBalance(accountId)).toBe(1075);
});

test('applies a new service worker and keeps IndexedDB records', async ({
  page,
  dbHelper,
  settingsPage,
  historyPage,
}) => {
  const script = await readFile('dist/sw.js', 'utf8');
  let revision = 1;
  const server = await preview({
    configFile: false,
    preview: { host: '127.0.0.1', port: 0 },
    plugins: [
      {
        name: 'test-service-worker-revision',
        configurePreviewServer({ middlewares }) {
          middlewares.use('/sw.js', (_request, response) => {
            response.setHeader('Content-Type', 'application/javascript');
            response.setHeader('Cache-Control', 'no-store');
            response.end(`${script}\n// Test revision ${revision}\n`);
          });
        },
      },
    ],
  });

  try {
    await page.addInitScript(() => {
      localStorage.setItem('finance-tracker-language', 'en');
      localStorage.setItem('finance-tracker-onboarding-completed', 'true');
    });
    const address = server.httpServer.address();
    if (!address || typeof address === 'string') throw new Error('Preview server has no port');
    await page.goto(`http://127.0.0.1:${address.port}/`);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    const accountId = await dbHelper.seedAccount({ ...testAccounts.usdCash(), balance: 1100 });
    const incomeSourceId = await dbHelper.seedIncomeSource(testIncomeSources.salary());
    const transactionId = await dbHelper.seedTransaction({
      type: 'income',
      amount: 100,
      currency: 'USD',
      accountId,
      incomeSourceId,
      comment: 'Before worker update',
    });
    await settingsPage.navigateTo('settings');

    revision += 1;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
    });
    const updateButton = page.getByRole('button', { name: 'Update', exact: true });
    await expect(updateButton).toBeVisible();
    await Promise.all([page.waitForNavigation(), updateButton.click()]);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await historyPage.navigateTo('history');
    await expect(page.getByText('Before worker update')).toBeVisible();
    expect(await dbHelper.getTransaction(transactionId)).toMatchObject({ accountId, amount: 100 });
    expect(await dbHelper.getAccountBalance(accountId)).toBe(1100);
  } finally {
    await server.close();
  }
});

test('restores a backup and retains linked transactions and balances after reload', async ({
  page,
  setupCleanState,
  settingsPage,
  historyPage,
  dbHelper,
}) => {
  await setupCleanState();
  await settingsPage.navigateTo('settings');

  const now = new Date();
  const timestamps = { createdAt: now, updatedAt: now };
  await page.locator('input[accept=".json"]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        accounts: [{ ...testAccounts.usdCash(), id: 12, balance: 950, ...timestamps }],
        categories: [{ id: 4, name: 'Food', color: '#000000', ...timestamps }],
        transactions: [
          {
            id: 35,
            type: 'expense',
            amount: 50,
            currency: 'USD',
            accountId: 12,
            categoryId: 4,
            comment: 'Restored expense',
            date: now,
            ...timestamps,
          },
        ],
      })
    ),
  });

  await expect(page.getByText('Data imported successfully!')).toBeVisible();
  await page.reload();
  await historyPage.navigateTo('history');
  await expect(page.getByText('Restored expense')).toBeVisible();
  expect(await dbHelper.getTransaction(35)).toMatchObject({
    accountId: 12,
    categoryId: 4,
    amount: 50,
  });
  expect(await dbHelper.getAccountBalance(12)).toBe(950);
});
