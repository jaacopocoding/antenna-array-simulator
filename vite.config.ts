import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // Plotly da solo pesa ~4 MB minificato: l'avviso di default (500 kB) non è utile qui.
  build: { chunkSizeWarningLimit: 5000 },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
