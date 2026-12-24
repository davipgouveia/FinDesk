import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Gera dist/precache.json com todos os arquivos do build pro service
 * worker guardar na instalação — assim o app inteiro (todas as telas,
 * não só as já visitadas) abre offline.
 */
function precacheManifest(): Plugin {
  return {
    name: 'hoje-vai-precache',
    generateBundle(_options, bundle) {
      const arquivos = Object.keys(bundle)
        .filter((nome) => /\.(?:js|css|html)$/.test(nome))
        .map((nome) => `/${nome}`)
      this.emitFile({
        type: 'asset',
        fileName: 'precache.json',
        source: JSON.stringify(arquivos),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), precacheManifest()],
  build: {
    // Vendors em chunks próprios: cacheiam entre deploys (só o código do
    // app muda) e baixam em paralelo — importante no mobile.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react'
          if (id.includes('@supabase')) return 'vendor-supabase'
          if (id.includes('@tanstack')) return 'vendor-query'
          if (id.includes('react-router')) return 'vendor-router'
          if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'vendor-motion'
          if (id.includes('lucide-react')) return 'vendor-icons'
        },
      },
    },
  },
})
