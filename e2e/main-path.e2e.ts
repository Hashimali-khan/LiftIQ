import { expect, test, type Page } from '@playwright/test';

const NAV = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });
/** The value under a label in a <dl> of numbers. */
const tile = (page: Page, label: string) => page.locator('dl > div').filter({ has: page.locator('dt', { hasText: label }) }).locator('dd');

test('register, onboard, get a plan, log a workout, a meal and a weight, and read the weekly report', async ({ page }) => {
  // `vite preview` sends the headers of vercel.json, so this also catches what they block.
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));

  await test.step('register', async () => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByRole('link', { name: 'REGISTER' }).click();
    await page.getByLabel('Name').fill('Test Athlete');
    await page.getByLabel('Email').fill(`e2e-${Date.now()}@example.test`);
    await page.getByLabel('Password', { exact: true }).fill('correct-horse-battery');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
  });

  await test.step('onboarding and plan', async () => {
    const born = `${new Date().getFullYear() - 30}-01-01`; // 30 years old on every day of the year
    await page.getByText('Male', { exact: true }).click();
    await page.getByLabel('Date of birth').fill(born);
    await page.getByLabel('Height', { exact: true }).fill('180');
    await page.getByLabel('Activity level').selectOption('moderate');
    await page.getByLabel('Current weight').fill('80');
    await page.getByLabel('Goal weight').fill('75');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByText('Fat loss', { exact: true }).click();
    await page.getByRole('button', { name: 'Create my plan' }).click();

    // BMR 10×80 + 6.25×180 − 5×30 + 5 = 1780. TDEE 1780 × 1.55 = 2759. Minus 0.5 kg × 7700 / 7 = 550.
    const plan = page.getByRole('region', { name: 'Your nutrition plan' });
    await expect(plan).toContainText('2,209 kcal per day');
    await expect(plan).toContainText('2,759 kcal a day');
    await expect(plan).toContainText('Mock plan');
    await page.getByRole('button', { name: 'Start using LiftIQ' }).click();
    await expect(page).toHaveURL(/\/today$/);
  });

  await test.step('log a workout', async () => {
    await NAV(page, 'Workouts').click();
    await page.getByRole('button', { name: 'Start empty workout' }).click();
    await page.getByRole('button', { name: 'Add exercise' }).click();
    await page.getByLabel('Search exercises').fill('flat barbell bench');
    await page.getByRole('button', { name: /^Flat Barbell Bench Press/ }).click();
    await page.getByLabel('Set 1 weight in kg').fill('60');
    await page.getByLabel('Set 1 reps', { exact: true }).fill('8');
    await page.getByLabel('Set 1 reps in reserve').fill('2');
    await page.getByRole('checkbox', { name: 'Set 1 done' }).click();
    await expect(page.getByRole('checkbox', { name: 'Set 1 done' })).toBeChecked();
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await page.getByRole('button', { name: 'Finish workout' }).click();
    const saved = page.getByRole('dialog', { name: 'Workout saved' });
    await expect(saved).toContainText('480 kg'); // 60 × 8
    await saved.getByRole('button', { name: 'Done' }).click();
  });

  await test.step('log a meal', async () => {
    await NAV(page, 'Nutrition').click();
    await page.getByRole('button', { name: 'Quick log' }).click();
    const dialog = page.getByRole('dialog', { name: 'Quick log' });
    await dialog.getByLabel('Food', { exact: true }).fill('Chicken and rice');
    for (const [label, value] of [['Calories (kcal)', '520'], ['Protein (g)', '40'], ['Carbs (g)', '60'], ['Fat (g)', '12'], ['Fiber (g)', '4']]) {
      await dialog.getByLabel(label).fill(value);
    }
    await dialog.getByRole('button', { name: 'Add food' }).click();
    await expect(page.getByText(/^Chicken and rice added to/)).toBeVisible();
  });

  await test.step('log a weight', async () => {
    await NAV(page, 'Analytics').click();
    await page.getByLabel('Weight in kg').fill('79.5');
    await page.getByRole('button', { name: 'Update weigh-in' }).click(); // onboarding saved 80 for today
    await expect(page.getByText(/^79\.5 kg saved for/)).toBeVisible();
  });

  await test.step('weekly report', async () => {
    await page.getByRole('link', { name: 'Reports' }).click();
    await expect(page.getByRole('button', { name: 'Weekly' })).toBeVisible();
    await expect(tile(page, 'Workouts')).toContainText('1');
    await expect(tile(page, 'Total volume')).toContainText('480 kg');
    await expect(tile(page, 'Average calories')).toContainText('520 kcal');
    await expect(tile(page, 'Average weight')).toContainText('79.5 kg');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  });

  expect(problems).toEqual([]);

  await test.step('the offline copy holds the app and no user data', async () => {
    await page.reload(); // from here on the service worker answers
    await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
    const stored = await page.evaluate(async () => {
      const names = await caches.keys();
      const requests = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
      return requests.flat().map(({ url }) => new URL(url).pathname);
    });
    expect(stored).toContain('/index.html');
    expect(stored.filter((path) => path !== '/index.html' && !path.startsWith('/assets/'))).toEqual([]);
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.getByText("We couldn't load your profile.")).toBeVisible();
    await page.context().setOffline(false);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
  });
});
