import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const politica =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; base-uri 'none'; form-action 'none'"

export default defineConfig({
  // Las librerías del proceso principal se incluyen en el paquete, así la app no necesita node_modules.
  main: { build: { externalizeDeps: false, minify: true, sourcemap: false } },
  preload: { build: { externalizeDeps: false, minify: true, rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: {
    // Nombres cortos: Windows no abre archivos cuya ruta completa pase los 260 caracteres.
    build: { minify: true, rollupOptions: { output: { entryFileNames: 'a/[hash].js', chunkFileNames: 'a/[hash].js', assetFileNames: 'a/[hash][extname]' } } },
    plugins: [
      react(),
      {
        name: 'politica-de-contenido',
        apply: 'build',
        transformIndexHtml: () => [
          { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: politica }, injectTo: 'head-prepend' }
        ]
      }
    ]
  }
})
