import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const built = new Date().toISOString();

// « target » : navigateurs des télés de quelques années.
// Chemins relatifs : fonctionne aussi dans un sous-dossier (GitHub Pages).
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    // Permet à une page déjà ouverte de voir qu'une version plus récente est en ligne.
    { name: "built", transformIndexHtml: () => [{ tag: "meta", attrs: { name: "built", content: built } }] },
  ],
  // « essai-voix.html » : page à part, sans lien depuis le site.
  build: { target: "chrome87", rollupOptions: { input: ["index.html", "essai-voix.html"] } },
  worker: { format: "es" },
  define: { __BUILT__: JSON.stringify(built) },
});
