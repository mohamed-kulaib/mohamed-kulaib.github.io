import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PAGES } from './helpers';

const KEY_PAGES = ['/', '/sira/', '/work/', '/media/', '/services/', '/guide/', '/contact/', '/sources/'];

test.describe('إمكانية الوصول — axe', () => {
  for (const path of KEY_PAGES) {
    test(`axe: ${path}`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const blocking = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(
        blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
        `axe violations on ${path}`
      ).toEqual([]);
    });
  }
});
