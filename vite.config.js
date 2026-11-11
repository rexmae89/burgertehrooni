import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { handleApiRequest } from './server/api.js'

function burgerGuysApiPlugin() {
  return {
    name: 'burgerguys-api',
    configureServer(server) {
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

export default defineConfig({
  plugins: [react(), tailwindcss(), burgerGuysApiPlugin()],
  server: {
    port: Number(process.env.PORT) || 3000,
    strictPort: false,
    host: true,
  },
})
