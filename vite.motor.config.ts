import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/motor.ts',
      name: 'BitMotorBundle',
      formats: ['iife'],
      fileName: () => 'motor.js',
    },
  },
});
