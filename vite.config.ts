import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "./",
  plugins: [
    react(),
    {
      name: "app-document-base",
      transformIndexHtml(html) {
        const documentBase = process.env.VITE_BASE_PATH || "/";
        return html.replace("<head>", `<head>\n    <base href="${documentBase}" />`);
      },
    },
  ],
});
