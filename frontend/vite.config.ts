import { defineConfig } from "vite";
export default defineConfig({
  server: {
    proxy: {
      "^/(api|examples|docs|openapi.json)": "http://127.0.0.1:8000",
    },
  },
  build: { chunkSizeWarningLimit: 700 },
});
