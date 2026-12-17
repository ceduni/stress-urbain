// Configuration de Vite, l'outil qui lance le site en développement et le construit pour l'hébergement
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // En développement, les adresses /api sont envoyées au serveur Express (port 3001).
    // Le site et le serveur semblent ainsi à la même adresse, sans problème de CORS.
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
