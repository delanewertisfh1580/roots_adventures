import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('fixture story runs its puzzle, persists progress, resumes and stays isolated from Roots', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const fixture = page.getByRole('button', { name: /Демонстрация головоломки и инвентаря/ });
  await expect(fixture).toBeVisible();
  await fixture.click();
  await page.getByRole('button', { name: 'НАЧАТЬ ГЛАВУ' }).click();
  await expect(page.getByRole('heading', { name: 'Запертая комната' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { name: 'Коридор' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { name: 'Запечатанные ворота' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { name: 'Тайный архив' })).toBeVisible();

  const widths = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  expect(await page.evaluate(() => localStorage.getItem('roots:session:v1:puzzle-inventory-fixture:snapshot'))).not.toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('roots:session:v1:roots-adventures:snapshot'))).toBeNull();

  await page.getByRole('link', { name: 'В МЕНЮ' }).click();
  await page.getByRole('button', { name: /Демонстрация головоломки и инвентаря/ }).click();
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByRole('heading', { name: 'Тайный архив' })).toBeVisible();

  await page.getByRole('link', { name: 'В МЕНЮ' }).click();
  await page.getByRole('button', { name: /Приключения Рутса/ }).click();
  await expect(page.getByRole('button', { name: 'Продолжить' })).toHaveCount(0);
});

test('an incompatible save is explained and only replaced after explicit confirmation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('roots:session:v1:roots-adventures:snapshot', JSON.stringify({ gameId: 'roots-adventures', saveVersion: 99 })));
  await page.goto('/');
  await page.getByRole('button', { name: /Приключения Рутса/ }).click();
  await expect(page.getByRole('status')).toContainText('Сохранение этой игры несовместимо');
  await expect(page.getByRole('button', { name: 'Продолжить' })).toHaveCount(0);
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'НАЧАТЬ ГЛАВУ' }).click();
  await expect(page.locator('#gameplay')).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('roots:session:v1:roots-adventures:snapshot') || '{}').saveVersion)).toBe(1);
});

test('catalog and book navigation work by keyboard and expose accessible names', async ({ page }) => {
  await page.goto('/');
  const storyButton = page.getByRole('button', { name: /Приключения Рутса/ });
  const coverWidth = await storyButton.locator('.ribbon-art').evaluate(async (element) => {
    const background = getComputedStyle(element).backgroundImage;
    const source = background.slice(background.indexOf('(') + 1, -1).replace(/^["']|["']$/g, '');
    const image = new Image();
    image.src = source;
    await image.decode();
    return image.naturalWidth;
  });
  expect(coverWidth).toBeGreaterThan(0);
  await storyButton.focus();
  await expect(storyButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Приключения Рутса' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'ЗАКЛАДКИ' })).toBeVisible();
  await expect(page.locator('#launch-chapter')).toHaveAccessibleName(/НАЧАТЬ ГЛАВУ/);
  await page.getByRole('button', { name: /ЛЕТОПИСЬ/ }).click();
  const dialog = page.getByRole('dialog', { name: 'История решений' });
  await expect(dialog).toBeVisible();
  await expect(page.locator('#ledger-close')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#ledger-back')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('#open-ledger')).toBeFocused();
});
