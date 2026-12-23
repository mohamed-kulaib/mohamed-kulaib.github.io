import type { Page } from '@playwright/test';

export const PAGES = [
  '/',
  '/sira/',
  '/work/',
  '/party/',
  '/media/',
  '/services/',
  '/guide/',
  '/contact/',
  '/sources/',
  '/privacy/',
  '/terms/',
  '/ip/',
  '/licensing/',
  '/accessibility/',
];

export async function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}
