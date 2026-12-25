import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// « target » : navigateurs des télés de quelques années.
// Chemins relatifs : fonctionne aussi dans un sous-dossier (GitHub Pages).
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { target: "chrome87" },
  define: { __BUILT__: JSON.stringify(new Date().toISOString()) },
});
