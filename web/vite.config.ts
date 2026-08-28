import path from "node:path"
import babel from "@rolldown/plugin-babel"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import tailwindcss from "@tailwindcss/vite"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { imagetools } from "vite-imagetools"

export default defineConfig({
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    imagetools(),
  ],
  envDir: path.resolve(import.meta.dirname, ".."),
  build: {
    target: "esnext",
  },
  resolve: {
    alias: {
      "@shared": path.resolve(import.meta.dirname, "../shared/src"),
      "@web": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    host: true,
    allowedHosts: true,
  },
})
