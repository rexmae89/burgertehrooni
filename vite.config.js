import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleApiRequest } from './server/api.js'

const filePath = (relative) => fileURLToPath(new URL(relative, import.meta.url))

function tehrooniApiPlugin() {
  return {
    name: 'tehrooni-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url || '/'
        const queryIndex = url.indexOf('?')
        const pathPart = queryIndex === -1 ? url : url.slice(0, queryIndex)
        const query = queryIndex === -1 ? '' : url.slice(queryIndex)
        if (pathPart === '/admin' || pathPart === '/admin/' || pathPart.startsWith('/admin/')) {
          req.url = `/admin.html${query}`
        }
        next()
      })

      server.middlewares.use(async (req, res, next) => {
        try {
          const handled = await handleApiRequest(req, res)
          if (!handled) next()
        } catch (err) {
          next(err)
        }
      })
    },
  }
}

function adminDirectoryPlugin() {
  let outDir = 'dist'
  return {
    name: 'tehrooni-admin-dir',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const source = path.join(outDir, 'admin.html')
      const target = path.join(outDir, 'admin', 'index.html')
      if (!fs.existsSync(source)) return
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.copyFileSync(source, target)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), tehrooniApiPlugin(), adminDirectoryPlugin()],
  server: {
    port: Number(process.env.PORT) || 3000,
    strictPort: false,
    host: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: filePath('./index.html'),
        admin: filePath('./admin.html'),
      },
    },
  },
})
