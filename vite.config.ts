import { defineConfig } from "vite";

// base: "./" にしておくと、GitHub Pages のどのURLに置いても動く
export default defineConfig({
  build: { chunkSizeWarningLimit: 1500 }, // Blocklyが大きいので警告の基準を上げる
  base: "./",
});
