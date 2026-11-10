import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { localViagens } from "./scripts/local-viagens.ts";

export default defineConfig({
  plugins: [tanstackRouter({ target: "react" }), react(), tailwind(), localViagens()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
