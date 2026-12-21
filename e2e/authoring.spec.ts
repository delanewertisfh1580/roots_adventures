import { test, expect } from '@playwright/test';

test('authoring workbench renders the scene graph, edits localized text and opens Player Runtime preview', async ({ page }) => {
  await page.goto('http://127.0.0.1:5174/');
  await expect(page.getByRole('button', { name: 'Validate & save' })).toBeVisible();
  await page.getByLabel('Game package').selectOption('roots-adventures');
  await expect(page.locator('.graph-node')).toHaveCount(165);

  const entryNode = page.getByRole('button', { name: /c01:/ });
  await entryNode.focus();
  await page.keyboard.press('Enter');
  await expect(entryNode).toBeFocused();
  const englishText = page.getByLabel('Scene text · EN');
  await expect(englishText).toBeVisible();
  await expect(englishText).toHaveValue(/.+/);
  await englishText.fill('Unsaved editor preview check');
  await expect(englishText).toHaveValue('Unsaved editor preview check');

  await page.getByRole('button', { name: 'Runtime preview' }).click();
  const preview = page.frameLocator('iframe[title="Player runtime preview"]');
  await expect(preview.getByRole('button', { name: /Приключения Рутса/ })).toBeVisible();
});
