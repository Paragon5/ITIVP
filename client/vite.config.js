import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backend = 'http://localhost:3000';
const proxied = ['/auth', '/tickets', '/admin', '/profile', '/api', '/socket.io'];

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(
      proxied.map((prefix) => [
        prefix,
        {
          target: backend,
          changeOrigin: true,
          ws: prefix === '/socket.io',
        },
      ])
    ),
  },
});
