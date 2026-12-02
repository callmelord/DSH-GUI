import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 打包成相对路径，Electron 用 file:// 加载 dist/index.html
export default defineConfig({
  plugins: [vue()],
  base: './',
  build: { outDir: 'dist', emptyOutDir: true }
})
