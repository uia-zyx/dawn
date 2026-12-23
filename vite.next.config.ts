import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// Separate hosted prototype. The existing npm run build is still standalone.
export default defineConfig({
  base:"./",worker:{format:"es"},
  plugins:[react(),{name:"dawn-next-entry",transformIndexHtml:{order:"pre",handler(html){return html.replace("/src/main.tsx","/src/mainNext.tsx");}}}],
  build:{target:"es2022",outDir:"dist-next",chunkSizeWarningLimit:6000,reportCompressedSize:false}
});
