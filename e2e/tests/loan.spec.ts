import { test, expect } from '../fixtures/test-base';
import { LoanForm } from '../page-objects/components/loan-form';
import { testAccounts } from '../fixtures/test-data';

test.describe('Loan Management', () => {
  test.beforeEach(async ({ setupCleanState }) => {
    await setupCleanState();
  });

  test('should create a loan given (money lent out) - account balance decreases', async ({
    page,
    loansPage,
    dbHelper,
  }) => {
    // Seed account
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    await dbHelper.refreshStoreData();
    await page.reload();

    const initialBalance = await dbHelper.getAccountBalance(accountId);
    const loanForm = new LoanForm(page);

    // Navigate to loans and add
    await loansPage.navigateTo('loans');
    await loansPage.clickAdd();

    // Fill form
    await loanForm.selectType('given');
    await loanForm.fillPersonName('John Doe');
    await loanForm.fillDescription('Vacation loan');
    await loanForm.fillAmount('500');
    await loanForm.selectAccount('USD Cash');
    await loanForm.save();

    // Verify loan appears in "Money Given" section
    await expect(loansPage.getLoanByPersonName('John Doe')).toBeVisible();

    // Verify account balance decreased (money went out)
    const newBalance = await dbHelper.getAccountBalance(accountId);
    expect(newBalance).toBe(initialBalance - 500);

    // Verify transaction was created
    const txCount = await dbHelper.getTransactionCount();
    expect(txCount).toBe(1);
  });

  test('should create a loan received (money borrowed) - account balance increases', async ({
    page,
    loansPage,
    dbHelper,
  }) => {
    // Seed account
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    await dbHelper.refreshStoreData();
    await page.reload();

    const initialBalance = await dbHelper.getAccountBalance(accountId);
    const loanForm = new LoanForm(page);

    // Navigate to loans and add
    await loansPage.navigateTo('loans');
    await loansPage.clickAdd();

    // Fill form
    await loanForm.selectType('received');
    await loanForm.fillPersonName('Jane Smith');
    await loanForm.fillDescription('Personal loan');
    await loanForm.fillAmount('1000');
    await loanForm.selectAccount('USD Cash');
    await loanForm.save();

    // Verify loan appears in "Money Received" section
    await expect(loansPage.getLoanByPersonName('Jane Smith')).toBeVisible();

    // Verify account balance increased (money came in)
    const newBalance = await dbHelper.getAccountBalance(accountId);
    expect(newBalance).toBe(initialBalance + 1000);
  });

  test('should create multi-currency loan (EUR loan, USD account)', async ({
    page,
    loansPage,
    dbHelper,
  }) => {
    // Seed USD account
    const accountId = await dbHelper.seedAccount(testAccounts.usdCash());
    await dbHelper.refreshStoreData();
    await page.reload();

    const initialBalance = await dbHelper.getAccountBalance(accountId);
    const loanForm = new LoanForm(page);

    // Navigate to loans and add
    await loansPage.navigateTo('loans');
    await loansPage.clickAdd();

    // Fill form with EUR currency for loan but USD account
    await loanForm.selectType('given');
    await loanForm.fillPersonName('Pierre');
    await loanForm.fillDescription('EUR loan');
    await loanForm.fillAmount('200');
    await loanForm.selectCurrency('EUR');
    await loanForm.selectAccount('USD Cash');

    // Should now show multi-currency mode
    const isMultiCurrency = await loanForm.isMultiCurrencyMode();
    expect(isMultiCurrency).toBe(true);

    // Fill account amount
    await loanForm.fillAccountAmount('220'); // USD equivalent
    await loanForm.save();

    // Verify account balance decreased by USD amount
    const newBalance = await dbHelper.getAccountBalance(accountId);
    expect(newBalance).toBe(initialBalance - 220);
  });

  test('should create a loan using the main-currency amount field (loan and account share a non-main currency)', async ({
    page,
    loansPage,
    dbHelper,
  }) => {
    // Main currency is USD (set by setupCleanState). Both the loan and its
    // account are EUR, so neither amount is in USD — the form must show a
    // manual USD conversion field.
    const accountId = await dbHelper.seedAccount(testAccounts.eurBank());
    await dbHelper.refreshStoreData();
    await page.reload();

    const initialBalance = await dbHelper.getAccountBalance(accountId);
    const loanForm = new LoanForm(page);

    await loansPage.navigateTo('loans');
    await loansPage.clickAdd();

    await loanForm.selectType('given');
    await loanForm.fillPersonName('Main Currency Create Test');
    await loanForm.fillAmount('300');
    await loanForm.selectCurrency('EUR');
    await loanForm.selectAccount('EUR Bank');

    // Loan currency and account currency match (not the dual-input
    // multi-currency case), but the main-currency field must still appear
    // since neither is USD.
    await loanForm.fillMainCurrencyAmount('330'); // USD equivalent
    await loanForm.save();

    // The loan must actually be created (balance moves, loan appears).
    const newBalance = await dbHelper.getAccountBalance(accountId);
    expect(newBalance).toBe(initialBalance - 300);
    await expect(loansPage.getLoanByPersonName('Main Currency Create Test')).toBeVisible();
  });

  test('should set due date for loan', async ({ page, loansPage, dbHelper }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    // Seed account
    await dbHelper.seedAccount(testAccounts.usdCash());
    await dbHelper.refreshStoreData();
    await page.reload();

    const loanForm = new LoanForm(page);

    await loansPage.navigateTo('loans');
    await loansPage.clickAdd();

    await loanForm.selectType('given');
    await loanForm.fillPersonName('Bob');
    await loanForm.fillAmount('300');
    await loanForm.setDueDate('2025-06-15');

    const form = page.getByRole('dialog').locator('form');
    const dateField = form.locator('#dueDate');
    await expect(dateField).toHaveValue('2025-06-15');
    const dateBox = (await dateField.boundingBox())!;
    const formBox = (await form.boundingBox())!;
    const descriptionBox = (await form.locator('#description').boundingBox())!;
    expect(dateBox.y).toBeGreaterThan(descriptionBox.y + descriptionBox.height);
    expect(dateBox.x).toBeGreaterThanOrEqual(formBox.x);
    expect(dateBox.x + dateBox.width).toBeLessThanOrEqual(formBox.x + formBox.width);
    expect(dateBox.x + dateBox.width).toBeLessThanOrEqual(320);

    await loanForm.selectAccount('USD Cash');
    await loanForm.save();

    await expect(loansPage.getLoanByPersonName('Bob')).toBeVisible();
  });

  test('should show loan summary amounts correctly', async ({ page, loansPage, dbHelper }) => {
    // Seed account
    await dbHelper.seedAccount(testAccounts.usdCash());
    await dbHelper.refreshStoreData();
    await page.reload();

    const loanForm = new LoanForm(page);

    // Create a loan given
    await loansPage.navigateTo('loans');
    await loansPage.clickAdd();
    await loanForm.selectType('given');
    await loanForm.fillPersonName('Person A');
    await loanForm.fillAmount('1000');
    await loanForm.selectAccount('USD Cash');
    await loanForm.save();

    // Create a loan received
    await loansPage.clickAdd();
    await loanForm.selectType('received');
    await loanForm.fillPersonName('Person B');
    await loanForm.fillAmount('500');
    await loanForm.selectAccount('USD Cash');
    await loanForm.save();

    // Verify "Owed to you" shows $1000
    await expect(loansPage.getOwedToYouAmount()).toContainText('1,000');

    // Verify "You owe" shows $500
    await expect(loansPage.getYouOweAmount()).toContainText('500');
  });
});
