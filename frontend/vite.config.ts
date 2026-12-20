import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  // Vite bakes this in at build time, so a missing value would ship a dead site.
  if (command === 'build' && !loadEnv(mode, process.cwd()).VITE_API_URL)
    throw new Error('Set VITE_API_URL to the ApiUrl output of "sam deploy" before building.')
  return { plugins: [react(), tailwindcss()] }
})
