import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    watch: {
      ignored: ['**/assets_refs/**', '**/output/**'],
    },
    /**
     * 【M6 DeepSeek 跨域转发预留配置】
     * 严禁前端代码直连 https://api.deepseek.com 触发浏览器 CORS 错误。
     * 进入 M6 接入 DeepSeek 叙事层时，取消下方注释并在本地通过 /api/deepseek 转发请求：
     *
     * proxy: {
     *   '/api/deepseek': {
     *     target: 'https://api.deepseek.com',
     *     changeOrigin: true,
     *     rewrite: (path) => path.replace(/^\/api\/deepseek/, ''),
     *   },
     * },
     */
  },
});
