import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import istanbul from 'vite-plugin-istanbul';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

// `VITE_COVERAGE=true` (see `pnpm dev:coverage`) instruments the app with
// istanbul so the Cypress E2E suite can collect `window.__coverage__`. Never
// enabled for production builds, so the shipped bundle is untouched.
const withCoverage = process.env.VITE_COVERAGE === 'true';

export default defineConfig({
  plugins: [
    react(),
    ...(withCoverage
      ? [
          istanbul({
            include: 'src/**/*.{ts,tsx}',
            exclude: ['node_modules', '__tests__', 'src/main.tsx'],
            extension: ['.ts', '.tsx'],
            requireEnv: false,
          }),
        ]
      : []),
  ],
  // Two pages: the CRM itself, and the calling page the Duncit CRM app loads in a hidden WebView.
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(projectRoot, 'index.html'),
        voipBridge: path.resolve(projectRoot, 'voip-bridge.html'),
      },
    },
  },
  server: { port: 2007, host: true, strictPort: true },
  preview: { port: 2007, host: true, strictPort: true },
  resolve: {
    // `@/` maps to `src/` so __tests__ specs don't need long relative paths.
    alias: {
      '@': path.resolve(projectRoot, 'src'),
    },
    dedupe: [
      'react',
      'react-dom',
      'react-router',
      '@emotion/react',
      '@emotion/styled',
      '@mui/material',
      '@mui/system',
    ],
  },
});
