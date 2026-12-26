// 默认同源 API。静态演示使用 ?mock=1，两个模式不共享会话。
const demo = new URLSearchParams(location.search).get('mock') === '1';
const key = demo ? 'link.demoSession' : 'link.session';
export const session = () => JSON.parse(sessionStorage.getItem(key));

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path, { post = false, body, auth = true, party } = {}) {
  const headers = {};
  if (auth) {
    const token = session()?.token;
    if (!token) throw new ApiError(401, 'UNAUTHORIZED', '请重新登录');
    headers.Authorization = 'Bearer ' + token;
  }
  const options = { method: post ? 'POST' : 'GET', headers, cache: 'no-store' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    const send = demo ? (await import('./mock.js?v=team2')).mockFetch : fetch;
    if (demo && party) options.party = party;
    response = await send('/api' + path, { ...options, signal: AbortSignal.timeout(10000) });
  } catch {
    throw new ApiError(0, 'NETWORK', '网络连接失败，请检查连接后重试');
  }

  if (response.status === 401) sessionStorage.removeItem(key);
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = response.status >= 500 ? '服务器暂时不可用，请稍后重试' : data?.error?.message;
    throw new ApiError(response.status, data?.error?.code, message || '请求失败，请稍后重试');
  }
  if (!data) throw new ApiError(502, 'BAD_RESPONSE', '无法读取游戏数据');
  return data;
}

const gamePath = id => '/games/' + encodeURIComponent(id);
const modify = (game, action, params) => request(gamePath(game.game_id) + '/' + action, {
  post: true, body: { ...params, revision: game.revision }
});

export const api = {
  async login(nickname) {
    const { token, nickname: name } = await request('/login', {
      post: true, auth: false, body: { nickname }
    });
    sessionStorage.setItem(key, JSON.stringify({ token, nickname: name }));
  },
  async logout() {
    await request('/logout', { post: true });
    sessionStorage.removeItem(key);
  },
  create: (difficulty, party) => request('/games', { post: true, body: { difficulty }, party }),
  // 仅在静态演示中启用，绝不向正式后端提交扩展操作。
  tactics: demo ? (game, type, target) => modify(game, type === 'pulse' ? 'pulse' : 'skill', { type, target }) : null,
  active: () => request('/games/active'),
  get: id => request(gamePath(id)),
  match: (game, p1, p2) => modify(game, 'match', { p1, p2 }),
  hint: game => modify(game, 'hint'),
  shuffle: game => modify(game, 'shuffle'),
  abandon: game => modify(game, 'abandon'),
  ranking: level => request('/ranking?difficulty=' + encodeURIComponent(level), { auth: false })
};
