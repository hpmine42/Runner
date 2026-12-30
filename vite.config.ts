import { defineConfig } from 'vite';

export default defineConfig({
  // Relative assets also work when the production build is hosted on GitHub Pages.
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Arena exposes the dev server through a generated e2b preview hostname.
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          'three-core': ['three'],
          'three-postprocessing': [
            'three/examples/jsm/postprocessing/EffectComposer.js',
            'three/examples/jsm/postprocessing/RenderPass.js',
            'three/examples/jsm/postprocessing/UnrealBloomPass.js',
            'three/examples/jsm/postprocessing/OutputPass.js',
          ],
        },
      },
    },
  },
});
