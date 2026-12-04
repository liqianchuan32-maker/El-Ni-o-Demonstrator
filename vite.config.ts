import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// 单文件离线构建：dist/index.html 包含全部 JS/CSS，评委双击即可离线打开。
export default defineConfig({
  base: "./",
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    target: "es2022",
    cssCodeSplit: false,
    assetsInlineLimit: 100 * 1024 * 1024,
    chunkSizeWarningLimit: 2000,
  },
  server: { host: "127.0.0.1", port: 5173 },
});
