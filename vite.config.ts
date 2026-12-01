import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// L'app est servie par GitHub Pages sous /pokemon-tracker/
export default defineConfig({
  base: '/pokemon-tracker/',
  plugins: [react(), tailwindcss()],
})
