/**
 * 博客图片上传（仅管理员）
 * POST /api/admin/upload   Content-Type: application/json
 *   通道一（本地文件）：{ data: "data:image/png;base64,...." }  （前端 FileReader 读出的 dataURL）
 *   通道二（外链转存）：{ url: "https://imagebed.cc/xxx" }        （服务端安全拉取后存进 R2）
 *   → 存入 R2 绑定 BUCKET，返回站内访问地址 { url }
 *
 * 为什么用 JSON 而不是 multipart：边缘环境对 multipart 解析不稳定，JSON 零依赖。
 * key 约定：只允许单层 key（不含 '/'），否则 Pages 的 [[key]] 路由会 404。
 *
 * 安全（2026-12-09）：外链拉取统一走 lib/safeImageFetch.ts，
 * 校验主机 / 禁自动重定向 / MIME 白名单 / magic bytes，杜绝 SSRF 与 SVG 存储型 XSS。
 * 本地 base64 通道也做 magic bytes 校验，防止把 HTML 伪装成图片存进 R2。
 */
import type { PagesFunction, R2Bucket } from '@cloudflare/workers-types';
import { AuthEnv, getCurrentUser, json } from '../../lib/auth';
import { fetchImageSafely, looksLikeImage, storeImage } from '../../lib/safeImageFetch';

interface UploadEnv extends AuthEnv {
  BUCKET?: R2Bucket;
}

const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
const EXT: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
  'image/gif': 'gif', 'image/avif': 'avif',
};

/** 通道二：安全拉取外链图片 → R2 */
async function fetchAndStore(url: string, env: UploadEnv): Promise<Response> {
  const img = await fetchImageSafely(url);
  if (!img) {
    // 不回显具体原因（可能泄露内网探测结果），统一给一句人话
    return json(
      { error: 'FETCH_FAILED', message: '无法转存这张图片：链接不可访问、不是受支持的图片格式，或超过 5MB。' },
      400
    );
  }
  return json({ url: await storeImage(env.BUCKET!, img) }, 200);
}

export const onRequestPost: PagesFunction<UploadEnv> = async ({ request, env }) => {
  const admin = await getCurrentUser(request, env);
  if (!admin || admin.role !== 'admin') return json({ error: 'FORBIDDEN' }, 403);

  if (!env.BUCKET) {
    return json(
      { error: 'R2_NOT_CONFIGURED', message: '图片上传需要先配置 R2 存储桶。暂时可直接使用「插入图片链接」功能填写图片网址。' },
      400
    );
  }

  const body = (await request.json().catch(() => null)) as any;
  const dataUrl: string = String(body?.data || '');
  const extUrl: string = String(body?.url || '');

  // 通道二优先：外链转存
  if (extUrl && !dataUrl) return fetchAndStore(extUrl, env);

  // 通道一：base64 dataURL（本地文件）
  const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return json({ error: 'NO_FILE', message: '没有收到有效的图片数据（dataURL 格式不符）' }, 400);

  const type = m[1].toLowerCase();
  const b64 = m[2].replace(/\s+/g, '');
  if (!ALLOWED.includes(type)) {
    return json({ error: 'BAD_TYPE', message: '仅支持 PNG / JPEG / WebP / GIF / AVIF 图片' }, 400);
  }
  if (Math.floor((b64.length * 3) / 4) > MAX_BYTES) {
    return json({ error: 'TOO_LARGE', message: '图片不能超过 5MB' }, 400);
  }

  let bytes: Uint8Array;
  try {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } catch {
    return json({ error: 'NO_FILE', message: '图片数据无法解码' }, 400);
  }
  if (bytes.length > MAX_BYTES) return json({ error: 'TOO_LARGE', message: '图片不能超过 5MB' }, 400);
  if (!looksLikeImage(bytes, type)) {
    return json({ error: 'BAD_TYPE', message: '文件内容与声明的图片格式不符' }, 400);
  }

  const url = await storeImage(env.BUCKET, { bytes, contentType: type, ext: EXT[type] });
  return json({ url }, 200);
};

export const onRequest: PagesFunction<UploadEnv> = async (ctx) => {
  if (ctx.request.method === 'POST') return onRequestPost(ctx);
  return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
};
