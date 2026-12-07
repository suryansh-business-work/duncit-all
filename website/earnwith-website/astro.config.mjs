import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { productDomainsPlugin } from '@duncit/brand/product-domains-build';

export default defineConfig({
  server: {
    port: 2025,
    host: true,
  },
  // The role pages are rendered here at build time; only their meeting booking
  // hydrates in the browser, as a React island.
  integrations: [react()],
  // productDomainsPlugin bakes the Tech portal's product domains into the build.
  vite: {
    plugins: [tailwindcss(), productDomainsPlugin()],
  },
});
