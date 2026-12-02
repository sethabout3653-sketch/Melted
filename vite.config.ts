import fs from 'fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import dyadComponentTagger from '@dyad-sh/react-vite-component-tagger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function copyEpgCachePlugin(): Plugin {
  return {
    name: 'copy-epg-cache-asset',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(outDir)) return;
      const epgSnapshot = path.resolve(__dirname, '.epg-cache.json');
      if (fs.existsSync(epgSnapshot)) {
        fs.copyFileSync(epgSnapshot, path.resolve(outDir, 'epg-cache.json'));
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const openRouterKey = env.OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY || '';

  return {
    define: {
      'process.env.OPENROUTER_API_KEY': JSON.stringify(openRouterKey),
    },
    envPrefix: ['VITE_', 'OPENROUTER_'],
    plugins: [
      dyadComponentTagger(),
      react(),
      tailwindcss(),
      copyEpgCachePlugin(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/firebase/') || id.includes('node_modules/@firebase/')) {
              return 'vendor-firebase';
            }
            if (id.includes('node_modules/motion/') || id.includes('node_modules/framer-motion/')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/hls.js/')) {
              return 'vendor-hls';
            }
            if (
              id.includes('node_modules/katex/') ||
              id.includes('node_modules/react-markdown/') ||
              id.includes('node_modules/remark-') ||
              id.includes('node_modules/rehype-') ||
              id.includes('node_modules/unified/') ||
              id.includes('node_modules/micromark') ||
              id.includes('node_modules/mdast') ||
              id.includes('node_modules/hast')
            ) {
              return 'vendor-markdown';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            if (
              id.includes('/src/data/channels.ts') ||
              id.includes('/src/data/freeTvChannels.json') ||
              id.includes('/src/data/rokuChannels.json') ||
              id.includes('/src/data/samsungChannels.json')
            ) {
              return 'data-tv-channels';
            }
            if (
              id.includes('/src/data/gnMathGames.json') ||
              id.includes('/src/data/ugsGames.json') ||
              id.includes('/src/data/ckvGames.json') ||
              id.includes('/src/data/luminBuiltinGames.json') ||
              id.includes('/src/data/gnMathFileMap.json')
            ) {
              return 'data-games';
            }
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      // Allow AI Studio dev/published previews, Cloudflare Pages, Vercel, custom domains, and tunnels
      allowedHosts: true,
      hmr: false,
      ws: false,
      watch: null,
    },
  };
});
