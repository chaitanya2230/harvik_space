import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

const apiTarget = process.env.VITE_DEV_PROXY_TARGET || 'http://localhost:8000'
const wsTarget = apiTarget.replace(/^http/, 'ws')

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          livekit: ['livekit-client', '@livekit/components-react'],
          vendor: ['react', 'react-dom', 'react-router-dom', '@reduxjs/toolkit', 'react-redux', 'axios'],
        },
      },
    },
  },
  server: {
    open: false,
    port: 5173,
    proxy: {
      '/api': apiTarget,
      '/token': apiTarget,
      '/logout': apiTarget,
      '/health': apiTarget,
      '/ws': {
        target: wsTarget,
        ws: true,
      },
    },
  },
  preview: {
    port: 5174,
    proxy: {
      '/api': apiTarget,
      '/token': apiTarget,
      '/logout': apiTarget,
      '/health': apiTarget,
      '/ws': {
        target: wsTarget,
        ws: true,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
