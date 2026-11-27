import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // DuckDB-WASM fetches the Parquet files with HTTP range requests. Vite's
    // dev server does not advertise Accept-Ranges by default, which makes
    // DuckDB fall back to downloading whole files.
    headers: {
      'Accept-Ranges': 'bytes',
    },
  },
})