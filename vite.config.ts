import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  plugins: [vue()],
  base: './',
  server: {
    host: '127.0.0.1',
    fs: { deny: ['**/.local/**', '**/.git/**', '**/.env*', '**/*.{crt,pem}'] },
  },
  preview: { host: '127.0.0.1' },
  build: { target: 'es2022' },
})
