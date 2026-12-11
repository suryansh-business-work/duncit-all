import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { productDomainsPlugin } from '@duncit/brand/product-domains-build';
import { brandSocialLinksPlugin } from '@duncit/brand/brand-social-build';

export default defineConfig({
  server: {
    port: 2025,
    host: true,
  },
  // The role pages are rendered here at build time; only their meeting booking
  // hydrates in the browser, as a React island.
  integrations: [react()],
  // productDomainsPlugin bakes the Tech portal's product domains into the build;
  // brandSocialLinksPlugin bakes Marketing's social profile links (footer + sameAs).
  vite: {
    plugins: [tailwindcss(), productDomainsPlugin(), brandSocialLinksPlugin()],
  },
});
