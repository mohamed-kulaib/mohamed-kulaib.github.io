// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://mohamed-kulaib.github.io',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/privacy') && !page.includes('/terms') && !page.includes('/ip') && !page.includes('/accessibility') && !page.includes('/licensing') && !page.includes('/admin') && !page.includes('/404'),
    }),
  ],
  vite: {
    build: { cssMinify: true },
  },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
});
