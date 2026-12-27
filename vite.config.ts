import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Caminhos relativos: o mesmo build funciona na raiz de um domínio ou em /colisoes/.
  base: './',
  plugins: [
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        id: './',
        name: 'Simulador de Colisões Elásticas',
        short_name: 'Colisões',
        description:
          'Seis esferas, física real e uma arena que fecha. Jogue contra uma IA, sem internet.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0a0a0a',
        theme_color: '#0a0a0a',
        categories: ['games', 'education'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,svg,png,woff2}'],
        // A interface é só em português: outros alfabetos não precisam ir para o aparelho.
        globIgnores: ['**/*-{cyrillic,cyrillic-ext,vietnamese,greek-ext}-*.woff2'],
        cleanupOutdatedCaches: true,
        // Atende a página já na primeira visita, sem esperar que ela seja recarregada.
        clientsClaim: true,
      },
    }),
  ],
  build: { target: 'es2022' },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
