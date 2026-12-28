import { defineConfig } from 'vite';
// The published site lives at /northshore-drive/; local play stays at /.
export default defineConfig(({ command, isPreview }) => ({ base: command === 'build' || isPreview ? '/northshore-drive/' : '/', build: { chunkSizeWarningLimit: 900 }, optimizeDeps: { include: ['three', 'three/addons/libs/meshopt_decoder.module.js'] } }));
