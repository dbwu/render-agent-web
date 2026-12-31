import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// All three entry points share the same public assets in development.
export default defineConfig({
  plugins: [vue(), {
    name: 'demo-media',
    configureServer(server) {
      server.middlewares.use((request, _, next) => {
        request.url = request.url?.replace(/^\/(mvp|full)\/(?=media\/|mark\.svg)/, '/')
        next()
      })
    },
  }],
})
