import { test, expect } from '../fixtures/test-base';
import { testAccounts, testCategories, testIncomeSources } from '../fixtures/test-data';

test.describe('Reports Page', () => {
  test.beforeEach(async ({ setupCleanState }) => {
    await setupCleanState();
  });

  test('should show empty state when no transactions exist', async ({ reportPage }) => {
    await reportPage.navigateTo('report');

    // Should show zero amounts
    await expect(reportPage.getIncomeAmount()).toContainText('0');
    await expect(reportPage.getExpensesAmount()).toContainText('0');

    // Should show empty state messages
    await expect(reportPage.getNoExpenseDataMessage()).toBeVisible();
    await expect(reportPage.getNoTransactionDataMessage()).toBeVisible();
  });

  test('should display monthly income correctly', async ({
    reportPage,
    dbHelper,
  }) => {
    // Seed data
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    const incomeId = await dbHelper.seedIncomeSource(testIncomeSources.salary());

    // Seed income transaction
    await dbHelper.seedTransaction({
      type: 'income',
      amount: 2500,
      currency: 'USD',
      accountId,
      incomeSourceId: incomeId,
      date: new Date(),
      comment: 'Monthly salary',
    });
    await dbHelper.refreshStoreData();

    // Navigate to reports
    await reportPage.navigateTo('report');

    // Verify income is displayed
    await expect(reportPage.getIncomeAmount()).toContainText('2,500');
  });

  test('should display monthly expenses correctly', async ({
    reportPage,
    dbHelper,
  }) => {
    // Seed data
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    const catId = await dbHelper.seedCategory(testCategories.food());

    // Seed expense transaction
    await dbHelper.seedTransaction({
      type: 'expense',
      amount: 150,
      currency: 'USD',
      accountId,
      categoryId: catId,
      date: new Date(),
      comment: 'Groceries',
    });
    await dbHelper.refreshStoreData();

    // Navigate to reports
    await reportPage.navigateTo('report');

    // Verify expense is displayed
    await expect(reportPage.getExpensesAmount()).toContainText('150');
  });

  test('should calculate net flow correctly (income - expenses)', async ({
    reportPage,
    dbHelper,
  }) => {
    // Seed data
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    const incomeId = await dbHelper.seedIncomeSource(testIncomeSources.salary());
    const catId = await dbHelper.seedCategory(testCategories.food());

    // Seed income ($3000)
    await dbHelper.seedTransaction({
      type: 'income',
      amount: 3000,
      currency: 'USD',
      accountId,
      incomeSourceId: incomeId,
      date: new Date(),
    });

    // Seed expense ($800)
    await dbHelper.seedTransaction({
      type: 'expense',
      amount: 800,
      currency: 'USD',
      accountId,
      categoryId: catId,
      date: new Date(),
    });
    await dbHelper.refreshStoreData();

    // Navigate to reports
    await reportPage.navigateTo('report');

    // Net flow should be $2200 ($3000 - $800)
    await expect(reportPage.getNetFlowAmount()).toContainText('2,200');
  });

  test('should show spending by category chart with data', async ({
    reportPage,
    dbHelper,
  }) => {
    // Seed data with multiple categories
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    const foodId = await dbHelper.seedCategory(testCategories.food());
    const transportId = await dbHelper.seedCategory(testCategories.transport());

    // Seed expenses to different categories
    await dbHelper.seedTransaction({
      type: 'expense',
      amount: 200,
      currency: 'USD',
      accountId,
      categoryId: foodId,
      date: new Date(),
    });
    await dbHelper.seedTransaction({
      type: 'expense',
      amount: 100,
      currency: 'USD',
      accountId,
      categoryId: transportId,
      date: new Date(),
    });
    await dbHelper.refreshStoreData();

    // Navigate to reports
    await reportPage.navigateTo('report');

    // Pie chart should be visible
    await expect(reportPage.getCategoryPieChart()).toBeVisible();

    // Category legend should show both categories
    const foodLegend = await reportPage.getCategoryLegendItem('Food');
    const transportLegend = await reportPage.getCategoryLegendItem('Transport');
    await expect(foodLegend).toBeVisible();
    await expect(transportLegend).toBeVisible();
  });

  test('shows cash flow for a surplus, a deficit and the current partial month', async ({
    page,
    reportPage,
    dbHelper,
  }, testInfo) => {
    await page.clock.setFixedTime(new Date(2026, 11, 22, 12));
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    const incomeSourceId = await dbHelper.seedIncomeSource(testIncomeSources.salary());
    const categoryId = await dbHelper.seedCategory(testCategories.food());

    for (const [month, income, expenses] of [
      [6, 9850, 7300],
      [7, 12480, 8160],
      [8, 9300, 8850],
      [9, 8100, 11560],
      [10, 12600, 9950],
      [11, 7850, 6210],
    ]) {
      const date = new Date(2026, month, 10, 12);
      await dbHelper.seedTransaction({
        type: 'income', amount: income, currency: 'USD', accountId, incomeSourceId, date,
      });
      await dbHelper.seedTransaction({
        type: 'expense', amount: expenses, currency: 'USD', accountId, categoryId, date,
      });
    }
    await dbHelper.seedTransaction({
      type: 'income', amount: 1000, currency: 'USD', accountId, incomeSourceId,
      date: new Date(2026, 11, 23, 12),
    });
    await dbHelper.refreshStoreData();
    await reportPage.navigateTo('report');

    const trend = reportPage.getTrendSection();
    const details = trend.getByRole('definition');
    const december = trend.getByRole('button', { name: 'December 2026, Partial month' });
    await expect(trend.getByText('thousand USD')).toBeVisible();
    await expect(trend.getByText('−5', { exact: true })).toBeVisible();
    await expect(trend.getByText('Through December 22', { exact: false })).toBeVisible();
    await expect(december).toHaveAttribute('aria-pressed', 'true');
    await expect(details.last()).toHaveText('+ 1,640.00 $');
    await testInfo.attach('Current partial month', {
      body: await trend.screenshot({ scale: 'css' }),
      contentType: 'image/png',
    });

    const august = trend.getByRole('button', { name: 'August 2026' });
    await august.tap();
    await expect(august).toHaveAttribute('aria-pressed', 'true');
    await expect(details.last()).toHaveText('+ 4,320.00 $');
    await testInfo.attach('Surplus month', {
      body: await trend.screenshot({ scale: 'css' }),
      contentType: 'image/png',
    });

    const october = trend.getByRole('button', { name: 'October 2026' });
    await october.tap();
    await expect(october).toHaveAttribute('aria-pressed', 'true');
    await expect(details.last()).toHaveText('- 3,460.00 $');
    await expect(trend.getByText('Partial month', { exact: true })).toHaveCount(0);
    await testInfo.attach('Deficit month', {
      body: await trend.screenshot({ scale: 'css' }),
      contentType: 'image/png',
    });

    await reportPage.goToPreviousMonth();
    await expect(trend.getByRole('button', { name: 'November 2026' })).toHaveAttribute('aria-pressed', 'true');
    await expect(trend.getByText('Through December 22', { exact: false })).toHaveCount(0);
  });

  test('should navigate to previous month', async ({ reportPage }) => {
    await reportPage.navigateTo('report');

    // Get current month text
    const currentMonthText = await reportPage.getCurrentMonthText().textContent();

    // Go to previous month
    await reportPage.goToPreviousMonth();

    // Month should have changed
    const newMonthText = await reportPage.getCurrentMonthText().textContent();
    expect(newMonthText).not.toBe(currentMonthText);
  });

  test('should navigate to next month', async ({ reportPage }) => {
    await reportPage.navigateTo('report');

    // First go back a month so we can go forward
    await reportPage.goToPreviousMonth();
    const prevMonthText = await reportPage.getCurrentMonthText().textContent();

    // Go to next month
    await reportPage.goToNextMonth();

    // Month should have changed
    const newMonthText = await reportPage.getCurrentMonthText().textContent();
    expect(newMonthText).not.toBe(prevMonthText);
  });

  test('should show different data when navigating months', async ({
    reportPage,
    dbHelper,
  }) => {
    // Seed data
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    const incomeId = await dbHelper.seedIncomeSource(testIncomeSources.salary());

    // Seed income in current month
    await dbHelper.seedTransaction({
      type: 'income',
      amount: 5000,
      currency: 'USD',
      accountId,
      incomeSourceId: incomeId,
      date: new Date(),
    });
    await dbHelper.refreshStoreData();

    // Navigate to reports - should show $5000 income
    await reportPage.navigateTo('report');
    await expect(reportPage.getIncomeAmount()).toContainText('5,000');

    // Go to previous month - should show $0 income
    await reportPage.goToPreviousMonth();
    await expect(reportPage.getIncomeAmount()).toContainText('0');
  });

  test('should display total balance from all accounts', async ({
    reportPage,
    dbHelper,
  }) => {
    // Seed multiple accounts with different balances
    await dbHelper.seedAccount({ ...testAccounts.usdCash(), balance: 1000 });
    await dbHelper.seedAccount({
      name: 'Savings',
      type: 'bank',
      currency: 'USD',
      balance: 2500,
      color: '#3b82f6',
      icon: 'piggy-bank',
      sortOrder: 1,
    });
    await dbHelper.refreshStoreData();

    await reportPage.navigateTo('report');

    // Total balance should be $3500 ($1000 + $2500)
    await expect(reportPage.getTotalBalanceAmount()).toContainText('3,500');
  });

  test('colors today green right after setup, since only today has been visited', async ({
    reportPage,
  }) => {
    // setupCleanState leaves exactly one recorded visit (today, via the app's own
    // startup flow) and no transactions.
    await reportPage.navigateTo('report');

    await expect(reportPage.getTodayCell()).toHaveClass(/bg-success/);
  });

  test('colors today red once it has a real expense', async ({ reportPage, dbHelper }) => {
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    const catId = await dbHelper.seedCategory(testCategories.food());

    await dbHelper.seedTransaction({
      type: 'expense',
      amount: 42,
      currency: 'USD',
      accountId,
      categoryId: catId,
      date: new Date(),
      comment: 'Lunch',
    });
    await dbHelper.refreshStoreData();

    await reportPage.navigateTo('report');

    await expect(reportPage.getTodayCell()).toHaveClass(/bg-destructive/);
  });

  test('does not color today red for loan transactions, only real expenses', async ({
    reportPage,
    dbHelper,
  }) => {
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());

    // A loan given today must not count as a "spend" day.
    await dbHelper.seedTransaction({
      type: 'loan_given',
      amount: 500,
      currency: 'USD',
      accountId,
      date: new Date(),
      comment: 'Lent to a friend',
    });
    await dbHelper.refreshStoreData();

    await reportPage.navigateTo('report');

    await expect(reportPage.getTodayCell()).toHaveClass(/bg-success/);
  });

  test('colors a day gray (not green) when the app was not opened that day', async ({
    reportPage,
    dbHelper,
  }) => {
    // A visit 3 days ago starts tracking, but 2 days ago has neither a visit
    // nor a transaction - a real gap the app can't vouch for.
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    await dbHelper.seedAppVisit(threeDaysAgo);
    // refreshStoreData reloads the page, which records today's own visit automatically.
    await dbHelper.refreshStoreData();

    await reportPage.navigateTo('report');

    const gapCell = reportPage.getDayCell(twoDaysAgo.getDate());
    await expect(gapCell).toHaveClass(/bg-secondary\/30/);
    await expect(gapCell).not.toHaveClass(/bg-success/);
  });
});
