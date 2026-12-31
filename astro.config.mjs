import { defineConfig } from 'astro/config';

// 站点为纯静态产物，部署在 Cloudflare（站点域名见 site）。
export default defineConfig({
  site: 'https://weathercore.cc.cd',
  output: 'static',
  markdown: {
    shikiConfig: {
      theme: 'github-light',
      wrap: true,
    },
  },
});
