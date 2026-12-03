import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const serverDeepseekKey = (env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_API_KEY || '').trim();
  const isGitHubPages = env.GITHUB_PAGES === 'true' || process.env.GITHUB_PAGES === 'true';
  const base = env.VITE_BASE_PATH || process.env.VITE_BASE_PATH || '/';

  return {
    base,
    plugins: [
      react(),
      ...(!isGitHubPages
        ? [
            cloudflare({
              config: {
                name: 'kalain-rpg',
                compatibility_date: '2026-11-29',
                workers_dev: true,
                assets: {
                  not_found_handling: 'single-page-application',
                },
                observability: {
                  enabled: true,
                  traces: {
                    enabled: true,
                  },
                },
              },
            }),
          ]
        : []),
    ],
    server: {
      port: 5173,
      allowedHosts: ['.trycloudflare.com'],
      watch: {
        ignored: ['**/assets_refs/**', '**/output/**'],
      },
      /**
       * 【M6 DeepSeek 跨域安全代理】
       * 前端严格只请求同源 /api/deepseek，严禁浏览器直连 https://api.deepseek.com 触发 CORS。
       * 若服务端 .env 配置了 DEEPSEEK_API_KEY 且请求头未携带客户端 Authorization，代理自动注入密钥。
       */
      proxy: {
        '/api/deepseek': {
          target: 'https://api.deepseek.com',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/deepseek/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              if (!proxyReq.getHeader('authorization') && serverDeepseekKey) {
                proxyReq.setHeader('Authorization', `Bearer ${serverDeepseekKey}`);
              }
            });
          },
        },
      },
    },
  };
});
