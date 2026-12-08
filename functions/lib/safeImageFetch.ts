/**
 * 外链图片的安全拉取（upload / rehost 共用）
 *
 * 为什么单独抽出来：两份上传代码以前各写一遍 fetch，规则容易改漏。
 * 之前的问题（2026-12-09 安全审计）：
 *   · 只校验协议，不校验目标主机 → 可以打内网 / 云元数据地址（SSRF）
 *   · redirect: 'follow' → 先用合规链接，再 302 跳进内网，绕过前置检查
 *   · 拉到的字节原样存进 R2 且公开可读 → SSRF 读回通道
 *   · MIME 只判断 `image/` 前缀 → image/svg+xml 通过，生成 .svg 后同源打开可执行脚本
 *
 * 四道关卡：协议与主机 → 逐跳重定向复核 → MIME 白名单 → 文件头 magic bytes。
 * 最后一道尤其关键：内网元数据返回的是 JSON/文本，不是图片头，会被直接丢弃，
 * 即使前面被绕过也拿不到可读回显。
 *
 * 已知局限（不假装解决）：Workers 的 fetch 不暴露 DNS 解析结果，
 * 所以「域名解析到内网 IP」的 DNS rebinding 需要在平台层拦截。
 * 这里的主机字符串校验 + 禁重定向已覆盖绝大多数实际攻击。
 */
import type { R2Bucket } from '@cloudflare/workers-types';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 2;
const TIMEOUT_MS = 10000;

/** MIME → R2 key 扩展名。固定映射，绝不用 MIME 字符串拼 key（会带进 ; charset 等字符） */
const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

export interface SafeImage {
  bytes: Uint8Array;
  contentType: string;
  ext: string;
}

/** 拒绝私网 / 环回 / 链路本地 / 云元数据 / 无点号的内网主机名 */
export function isForbiddenHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === 'metadata' ||
    h === 'metadata.google.internal' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost') ||
    !h.includes('.') // 无点号的主机名基本都是内网短名
  ) return true;

  // IPv6
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;

  // IPv4
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (
      a === 0 || a === 10 || a === 127 || a === 169 && b === 254 ||
      a === 172 && b >= 16 && b <= 31 ||
      a === 192 && b === 168 ||
      a === 100 && b >= 64 && b <= 127 ||
      a >= 224
    ) return true;
  }
  return false;
}

/** 校验真实文件头，防止「Content-Type 说是图片、内容其实是 HTML/JSON」 */
export function looksLikeImage(bytes: Uint8Array, contentType: string): boolean {
  const b = bytes;
  if (b.length < 12) return false;
  switch (contentType) {
    case 'image/png':
      return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
        b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;
    case 'image/jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/gif':
      return b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38;
    case 'image/webp':
      return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
    case 'image/avif':
      return b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
    default:
      return false;
  }
}

/** 取纯 MIME（去掉 `; charset=...` 之类参数） */
function normalizeMime(raw: string): string {
  return (raw || '').toLowerCase().split(';')[0].trim();
}

/**
 * 安全地拉取一张外链图片。任何一步不合格都返回 null（调用方自行降级，不抛错、不回显细节）。
 */
export async function fetchImageSafely(rawUrl: string): Promise<SafeImage | null> {
  let current = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let u: URL;
    try {
      u = new URL(current);
    } catch {
      return null;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.username || u.password) return null; // 禁 userinfo 混淆
    if (isForbiddenHost(u.hostname)) return null;

    let res: Response;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      res = await fetch(u.toString(), {
        signal: ctrl.signal,
        redirect: 'manual', // 自己逐跳复核，绝不让 fetch 偷偷跳到内网
        headers: { 'User-Agent': 'yushu-blog-media/1.0', Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif' },
      });
      clearTimeout(timer);
    } catch {
      return null;
    }

    // 重定向：复核 Location 的协议与主机，再进入下一轮
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc || hop === MAX_REDIRECTS) return null;
      try {
        current = new URL(loc, u).toString();
      } catch {
        return null;
      }
      continue;
    }

    if (!res.ok) return null;

    const ct = normalizeMime(res.headers.get('content-type') || '');
    if (!(ct in MIME_EXT)) return null; // 白名单外一律拒（含 image/svg+xml）

    // Content-Length 预判，避免先把超大响应读进内存
    const cl = Number(res.headers.get('content-length') || '0');
    if (cl > MAX_BYTES) return null;

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await res.arrayBuffer());
    } catch {
      return null;
    }
    if (bytes.length > MAX_BYTES) return null;
    if (!looksLikeImage(bytes, ct)) return null; // 挡住伪装成图片的 HTML/JSON（SSRF 回显）

    return { bytes, contentType: ct, ext: MIME_EXT[ct] };
  }
  return null;
}

/** 生成单层 R2 key（[[key]] 路由只能稳定匹配单层） */
export function imageKey(ext: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `blog-${ts}-${rand}.${ext}`;
}

/** 存进 R2 并返回站内地址 */
export async function storeImage(bucket: R2Bucket, img: SafeImage): Promise<string> {
  const key = imageKey(img.ext);
  await bucket.put(key, img.bytes, { httpMetadata: { contentType: img.contentType } });
  return '/api/blog-media/' + key;
}
