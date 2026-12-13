import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
export default defineConfig({ plugins: [react()], server: { host: '127.0.0.1', port: 5173, strictPort: true, fs: { deny: ['**/data/**', '**/server/**', '**/.env', '**/.env.*', '**/*.{crt,pem}', '**/.git/**'] }, proxy: { '/api': 'http://127.0.0.1:4310', '/catalog': 'http://127.0.0.1:4310' } } })
