import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Chemins relatifs : fonctionne aussi dans un sous-dossier (GitHub Pages).
export default defineConfig({ base: "./", plugins: [react()] });
