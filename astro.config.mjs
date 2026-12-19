// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://mohamed-kulaib.github.io',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/privacy') && !page.includes('/terms') && !page.includes('/ip') && !page.includes('/accessibility') && !page.includes('/licensing'),
    }),
  ],
  vite: {
    build: { cssMinify: true },
  },
  prefetch: { prefetchAll: true, defaultStrategy: 'viewport' },
});
