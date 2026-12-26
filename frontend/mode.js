// 开发者模式只在本地 Mock 分支生效，不能改变真实 HTTP 请求或正常会话。
const params = new URLSearchParams(globalThis.location?.search);
export const demo = params.get('mock') === '1';
export const developer = demo && params.get('dev') === '1';
export const environment = developer ? 'dev' : demo ? 'demo' : 'live';
