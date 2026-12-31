import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import { ogSpecs, renderOg, type OgSpec } from '../../data/og';

export function getStaticPaths() {
  return ogSpecs().map((spec) => ({ params: { key: spec.key }, props: { spec } }));
}

export const GET: APIRoute = async ({ props }) => {
  const spec = props.spec as OgSpec;
  try {
    const png = await renderOg(spec);
    return new Response(png, {
      headers: { 'Content-Type': 'image/png' },
    });
  } catch {
    // 字体缺失等异常时退回静态兜底图，保证构建不因分享卡中断。
    const fallback = path.join(process.cwd(), 'public', 'og-fallback.png');
    if (fs.existsSync(fallback)) {
      return new Response(fs.readFileSync(fallback), { headers: { 'Content-Type': 'image/png' } });
    }
    return new Response('OG image unavailable', { status: 404 });
  }
};
