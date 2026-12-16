// Configuration de Vite, l'outil qui lance le site en développement et le construit pour l'hébergement
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
})
