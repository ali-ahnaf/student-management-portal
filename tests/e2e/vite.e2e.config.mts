import react from '../../frontend/node_modules/@vitejs/plugin-react/dist/index.js';
import { API_URL } from './ports';

export default {
  plugins: [react()],
  server: {
    proxy: {
      '/api': API_URL,
    },
  },
};
