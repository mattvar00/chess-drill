import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 0 },
  // onnxruntime-web : la version WebAssembly seule (celle par défaut embarque WebGPU, 29 Mo, au-dessus de la limite de 25 Mo par fichier de Cloudflare)
  resolve: { alias: { 'onnxruntime-web': 'onnxruntime-web/wasm' } },
  worker: { format: 'es' },   // Maia (engine/maia.worker.ts) charge son moteur d'inférence à la demande
  // les machines de GitHub sont plus lentes : un test qui relit tout le cours y dépasse vite les 5 secondes par défaut
  test: { globals: true, environment: 'node', testTimeout: 60000 },
});
