import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import http from 'node:http'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

const backend = process.env.VITE_BACKEND || 'http://127.0.0.1:3923'

// Dev-only: forward copyparty API requests (paths with ?ls) to the
// copyparty backend so fetch() stays same-origin and avoids the
// server-side Origin check. Production serves the build from
// copyparty itself, so no proxy is needed there.
function copypartyProxy(): Plugin {
  return {
    name: 'copyparty-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? ''
        // forward API traffic: ?ls listings, ?shares, plus all
        // mutations (uploads, mkdir, delete). Vite assets are GET only.
        if (!url.includes('?ls') && !url.includes('?shares') && req.method === 'GET') return next()
        const target = new URL(url, backend)
        const headers = { ...req.headers, host: target.host };
        // Drop Origin: copyparty rejects mutating requests whose
        // Origin doesn't match Host, and the proxy is trusted
        // (dev-only). Without it the request is treated as
        // same-origin by the backend.
        delete headers.origin;
        delete headers.referer;
        const proxy = http.request(
          {
            hostname: target.hostname,
            port: target.port || 80,
            path: target.pathname + target.search,
            method: req.method,
            headers,
          },
          (upstream) => {
            res.writeHead(upstream.statusCode ?? 502, upstream.headers)
            upstream.pipe(res)
          },
        )
        proxy.on('error', (err) => {
          res.writeHead(502, { 'content-type': 'text/plain' })
          res.end('backend unreachable: ' + (err.message || 'error'))
        })
        req.pipe(proxy)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), copypartyProxy()],
  // stable filenames: copyparty's resource manifest (RES) lists
  // files by name, so hashed names would break serving.
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/index.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]',
      },
    },
  },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
    },
  },
})
