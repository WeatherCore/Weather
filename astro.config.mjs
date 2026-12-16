import { defineConfig } from 'astro/config';

// 站点为纯静态产物：不牵扯部署方式，构建后得到一堆可直接托管的静态文件。
export default defineConfig({
  site: 'https://example.com',
  output: 'static',
  markdown: {
    shikiConfig: {
      theme: 'github-light',
      wrap: true,
    },
  },
});
