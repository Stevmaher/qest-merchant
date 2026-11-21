import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({plugins:[react()],build:{rollupOptions:{input:process.env.WAAD_NATIVE_BUILD==='1'?{merchant:'index.html'}:{merchant:'index.html',admin:'admin.html'}}}});
