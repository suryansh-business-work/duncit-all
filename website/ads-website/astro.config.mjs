import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { productDomainsPlugin } from '@duncit/brand/product-domains-build';

export default defineConfig({
  server: {
    port: 2020,
    host: true,
  },
  // productDomainsPlugin bakes the Tech portal's product domains into the build.
  vite: {
    plugins: [tailwindcss(), productDomainsPlugin()],
  },
});
