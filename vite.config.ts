import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import vercel from './vercel.json' with {type: 'json'};

// `vite preview` sends the headers of production, so a security rule that breaks the app shows up
// locally. Only the address of a local Supabase (end-to-end test) is added.
const headers = Object.fromEntries(vercel.headers[0].headers.map(({key, value}) => [
  key, value.replace('connect-src', `connect-src ${process.env.VITE_SUPABASE_URL ?? ''}`),
]));

export default defineConfig(({command, isPreview}) => {
  // Older .env files contain NODE_ENV=development, which would put the slow development
  // version of React into the build. An empty value here makes Vite ignore that line.
  if (command === 'build' || isPreview) process.env.VITE_USER_NODE_ENV = '';

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          // Libraries change rarely, so browsers keep these files when only our code changes.
          codeSplitting: {
            groups: [
              {name: 'react', test: /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//},
              {name: 'supabase', test: /node_modules\/@supabase\//},
            ],
          },
        },
      },
    },
    preview: {headers},
    server: {
      // The backend's ALLOWED_ORIGINS and the Supabase redirect URLs name port 3000.
      port: 3000,
      strictPort: true,
      proxy: { "/api": { target: process.env.FASTAPI_PROXY_TARGET || "http://127.0.0.1:8000", changeOrigin: true } },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
