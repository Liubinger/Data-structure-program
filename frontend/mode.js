// 开发者模式只在本地 Mock 分支生效，不能改变真实 HTTP 请求或正常会话。
const params = new URLSearchParams(globalThis.location?.search);
export const demo = params.get('mock') === '1';
export const developer = demo && params.get('dev') === '1';
export const environment = developer ? 'dev' : demo ? 'demo' : 'live';

// 会话缓存来自当前标签页。旧版本残留或不完整的 JSON 不能阻止页面启动。
export function readSessionRecord(key) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved;
  } catch { /* 保留其他入口和长期存档 */ }
  return null;
}
