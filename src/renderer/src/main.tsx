import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './estilos.css'
import { App } from './App'

createRoot(document.getElementById('raiz')!).render(<App />)
