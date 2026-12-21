import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  cacheDir: "node_modules/.vite-dawn",
  optimizeDeps: {
    // Pre-bundle both the runtime and lazy shader imports together. Otherwise
    // a late shader import may run against a second ShaderStore after HMR.
    include: [
      "@babylonjs/core/Engines/shaderStore",
      "@babylonjs/core/Shaders/default.vertex",
      "@babylonjs/core/Shaders/default.fragment",
      "@babylonjs/core/Shaders/shadowMap.vertex",
      "@babylonjs/core/Shaders/shadowMap.fragment",
      "@babylonjs/core/Shaders/depthBoxBlur.fragment",
      "@babylonjs/core/Shaders/ShadersInclude/shadowMapFragmentSoftTransparentShadow",
    ],
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 6000,
    reportCompressedSize: false,
  },
});
