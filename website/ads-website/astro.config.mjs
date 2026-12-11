import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { productDomainsPlugin } from '@duncit/brand/product-domains-build';
import { brandSocialLinksPlugin } from '@duncit/brand/brand-social-build';

export default defineConfig({
  server: {
    port: 2020,
    host: true,
  },
  // productDomainsPlugin bakes the Tech portal's product domains into the build;
  // brandSocialLinksPlugin bakes Marketing's social profile links (footer + sameAs).
  vite: {
    plugins: [tailwindcss(), productDomainsPlugin(), brandSocialLinksPlugin()],
  },
});
