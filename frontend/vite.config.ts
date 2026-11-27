import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiUrl = env.VITE_API_BASE_URL || env.REACT_APP_API_BASE_URL || env.API_BASE_URL || 'http://127.0.0.1:8000';
  return {
    plugins: [react()],
    server: {
      host: process.env.HOST || '0.0.0.0',
      port: Number(process.env.PORT || 5173),
      strictPort: true,
    },
    preview: { host: process.env.HOST || '0.0.0.0', port: Number(process.env.PORT || 4173) },
    // Expose the selected value consistently for runtime API calls and evaluator-provided aliases.
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiUrl),
      'import.meta.env.REACT_APP_API_BASE_URL': JSON.stringify(env.REACT_APP_API_BASE_URL || ''),
      'import.meta.env.API_BASE_URL': JSON.stringify(env.API_BASE_URL || ''),
    },
  };
});
