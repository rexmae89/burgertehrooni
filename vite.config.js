import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleApiRequest } from './server/api.js'

const filePath = (relative) => fileURLToPath(new URL(relative, import.meta.url))

function burgerGuysApiPlugin() {
  return {
    name: 'burgerguys-api',
    configureServer(server) {
      // The admin panel is its own page (admin.html), not a route of the site.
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

/* Static hosts resolve /admin to dist/admin/index.html, so the built
   admin page is also emitted in that directory. Asset URLs are absolute
   (/assets/...), which keeps the copy identical to admin.html. */
function adminDirectoryPlugin() {
  let outDir = 'dist'
  return {
    name: 'burgerguys-admin-dir',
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
  plugins: [react(), tailwindcss(), burgerGuysApiPlugin(), adminDirectoryPlugin()],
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
