import { test, expect } from '@playwright/test';
import { PAGES, collectErrors } from './helpers';

test.describe('الموقع: تحقق عام لكل الصفحات', () => {
  for (const path of PAGES) {
    test(`GET ${path}`, async ({ page }) => {
      const errors = await collectErrors(page);
      const res = await page.goto(path, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);

      await expect(page.locator('body')).toContainText(/\S/);
      await expect(page.locator('#main')).toBeVisible();
      expect(await page.locator('html').getAttribute('lang')).toBe('ar');
      expect(await page.locator('html').getAttribute('dir')).toBe('rtl');
      expect(await page.locator('h1').first().isVisible()).toBeTruthy();
      expect(errors, `console errors on ${path}`).toEqual([]);
    });
  }

  test('الرئيسية تعرض البيانات الأساسية', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toContainText('محمد يحيى كليب');
    await expect(page.getByText('الإسكان والمرافق العامة والتعمير').first()).toBeVisible();
    for (const name of ['النائب محمد يحيى كليب', 'شعار مجلس النواب', 'شعار حزب حماة الوطن']) {
      const image = page.getByRole('img', { name, exact: true });
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    }
    await page.goto('/sira/', { waitUntil: 'networkidle' });
    const portrait = page.getByRole('img', { name: 'النائب محمد يحيى كليب', exact: true });
    await expect(portrait).toBeVisible();
    await expect.poll(() => portrait.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  });

  test('القائمة الجوال تفتح وتغلق', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });
    const toggle = page.locator('#menu-toggle');
    await toggle.click();
    await expect(page.locator('#mobile-menu')).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAttribute('aria-label', 'إغلاق القائمة');
    await page.keyboard.press('Escape');
    await expect(page.locator('#mobile-menu')).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('تبديل الوضع الداكن يعمل ويحفظ الاختيار', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const toggle = page.getByRole('button', { name: /تبديل الوضع الداكن|التبديل إلى الوضع/ }).first();
    await toggle.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('معرض الصور يفتح نافذة التكبير', async ({ page }) => {
    await page.goto('/media/', { waitUntil: 'networkidle' });
    const items = page.locator('[data-gallery-item]');
    if ((await items.count()) === 0) {
      await expect(page.getByText('معرض الصور', { exact: true })).toHaveCount(0);
      return;
    }
    await items.first().click();
    const dialog = page.locator('#gallery-lightbox');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('open', '');
    await page.getByRole('button', { name: 'إغلاق المعرض' }).click();
    await expect(dialog).toBeHidden();
  });

  test('التصفية في المركز الإعلامي تعمل', async ({ page }) => {
    await page.goto('/media/', { waitUntil: 'networkidle' });
    const search = page.locator('[data-filter-search]');
    await search.fill('ترشح');
    const total = await page.locator('[data-filter-item]').count();
    const visible = page.locator('[data-filter-item]:not(.hidden)');
    await expect(visible.first()).toBeVisible();
    expect(await visible.count()).toBeLessThan(total);
    for (const text of await visible.evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.search ?? ''))) {
      expect(text).toContain('ترشح');
    }
  });

  test('روابط الأقسام تعمل', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    for (const href of ['/sira/', '/work/', '/media/', '/services/', '/contact/', '/sources/']) {
      const resp = await page.request.get(href);
      expect(resp.status(), href).toBe(200);
    }
  });
});

test('office contact, privacy scope and share image', async ({ page }) => {
  await page.goto('/contact/');
  await expect(page.getByText('طريق مصر أسيوط السريع، بجوار جهاز شؤون البيئة.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'فتح الموقع على الخريطة' })).toHaveAttribute('href', 'https://maps.app.goo.gl/NvN9ZiuoYNSXhcuw7?g_st');
  await expect(page.getByText('يرجى الاستفسار عن مواعيد العمل قبل الزيارة.')).toBeVisible();
  await page.goto('/privacy/');
  await expect(page.getByText(/الرقم القومي وبيانات التواصل/)).toBeVisible();
  await page.goto('/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  const og = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(og).toBeTruthy();
  expect((await page.request.get(new URL(og!).pathname)).status()).toBe(200);
});
