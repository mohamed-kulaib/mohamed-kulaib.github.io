import { test, expect, type Browser } from '@playwright/test';

test.describe('استجابة والتخطيط', () => {
  test('لا أفقية أفاض على الرئيسية (هاتف/لوحة/سطح)', async ({ page }) => {
    for (const [w, h] of [[390, 844], [834, 1194], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/', { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow at ${w}px`).toBeLessThanOrEqual(1);
    }
  });

  test('قائمة الجوال تظهر عند 390px وتختفي عند 1440px', async ({ browser }) => {
    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: false });
    const mp = await mobile.newPage();
    await mp.goto('/', { waitUntil: 'networkidle' });
    await expect(mp.getByRole('button', { name: 'فتح القائمة' })).toBeVisible();

    const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const dp = await desktop.newPage();
    await dp.goto('/', { waitUntil: 'networkidle' });
    await expect(dp.getByRole('button', { name: 'فتح القائمة' })).toBeHidden();
    await expect(dp.getByRole('navigation', { name: 'التنقل الرئيسي' })).toBeVisible();

    await mobile.close();
    await desktop.close();
  });

  test('الصور لا تتجاوز إطارها', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/media/', { waitUntil: 'networkidle' });
    const bad = await page.evaluate(() =>
      Array.from(document.images)
        .filter((img) => img.naturalWidth > 0)
        .filter((img) => img.getBoundingClientRect().width > window.innerWidth + 2)
        .map((img) => img.currentSrc)
    );
    expect(bad).toEqual([]);
  });
});

test('public polish: mobile layout and editorial cleanliness', async ({ page }) => {
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ['/', '/sira/', '/services/', '/guide/', '/party/', '/work/', '/contact/']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path + ':' + width).toBeLessThanOrEqual(1);
      await expect(page.locator('body')).not.toContainText(/نسخة تجريبية V1 Beta|قائمة الفحوص|لماذا لا نماذج في هذه المرحلة|Google Apps Script|POMS/);
      await expect(page.locator('#site-header a[aria-label*="الرئيسية"]')).not.toContainText(/^ك$/);
    }
  }
});
