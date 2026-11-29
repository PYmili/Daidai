import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'

const sharedAlias = resolve('src/shared')

export default defineConfig({
  main: {
    resolve: {
      alias: {
        '@shared': sharedAlias
      }
    }
  },
  preload: {
    resolve: {
      alias: {
        '@shared': sharedAlias
      }
    }
  },
  renderer: {
    resolve: {
      alias: {
        '@': resolve('src/renderer/src'),
        '@renderer': resolve('src/renderer/src'),
        '@shared': sharedAlias
      }
    },
    plugins: [vue(), tailwindcss()]
  }
})
