/**
 * IndexNow —— 发文后主动通知搜索引擎（必应 / Yandex / Seznam / Naver 共用这套协议）
 *
 * 为什么值得做：等爬虫自己发现一篇新文章，快则几小时、慢则几天；
 * IndexNow 是「我这儿有新内容，地址在这」的主动推送，通常几分钟内就会被抓。
 * 谷歌不参与 IndexNow（它走 GSC 的 sitemap + 请求编入索引），两套并行不冲突。
 *
 * 怎么证明这个 key 是站长的：搜索引擎收到推送后会去 GET `keyLocation`，
 * 校验返回内容**逐字符等于 key**。所以 key 必须同时存在于两处：
 *   · `public/<key>.txt`（线上就是 /<key>.txt）
 *   · 本文件的 INDEXNOW_KEY
 * 两者对不上，推送会被 403 拒绝。
 *
 * 铁律：这个函数**永不抛错**。发文成功是主业务，通知搜索引擎只是锦上添花，
 * 绝不能因为上游抖动把老师的文章卡在"发布失败"。
 */

/** 32 位十六进制，与 public/<key>.txt 的内容完全一致 */
export const INDEXNOW_KEY = '3ccaa98ce52e496bec9b2757fadb5abe';

/** key 文件的线上地址（相对于站点根） */
export const INDEXNOW_KEY_PATH = `/${INDEXNOW_KEY}.txt`;

const ENDPOINT = 'https://api.indexnow.org/indexnow';

/**
 * 推送若干条 URL。
 * @param origin 站点主地址（如 https://aiyushu.de5.net）
 * @param urls   要通知的绝对地址；单次上限 10000 条
 * @returns 是否被接受（200/202 为成功）；任何异常都返回 false，不抛出
 */
export async function pingIndexNow(origin: string, urls: string[]): Promise<boolean> {
  const list = Array.from(new Set(urls.filter(Boolean))).slice(0, 10000);
  if (!list.length) return false;

  try {
    const host = new URL(origin).host;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host,
        key: INDEXNOW_KEY,
        keyLocation: origin + INDEXNOW_KEY_PATH,
        urlList: list,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      console.error('IndexNow rejected:', res.status, (await res.text().catch(() => '')).slice(0, 200));
      return false;
    }
    return true;
  } catch (e) {
    console.error('IndexNow failed:', String(e));
    return false;
  }
}
