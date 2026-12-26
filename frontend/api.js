// 默认同源 API。静态演示使用 ?mock=1，两个模式不共享会话。
import { demo, developer } from './mode.js';
const key = developer ? 'link.devSession' : demo ? 'link.demoSession' : 'link.session';
export const session = () => JSON.parse(sessionStorage.getItem(key));

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path, { post = false, body, auth = true, party, pin } = {}) {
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
    if (developer && post && path.includes('/games/') && !path.endsWith('/debug')) {
      const fault=sessionStorage.getItem('link.inject');
      sessionStorage.removeItem('link.inject');
      if(fault==='network') throw Error('offline');
      if(fault==='409') options.body=JSON.stringify({...body,revision:-1});
    }
    const send = demo ? (await import('./mock.js?v=encore21')).mockFetch : fetch;
    if (demo && party) options.party = party;
    if (demo && pin) options.pin = pin;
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
  const t = data.state?.tactics;
  if (!demo && t) {
    const now = data.server_now_ms ?? data.state.server_now_ms;
    const offset = now ? Date.now() - now : 0;
    const local = time => time ? time + offset : 0;
    for (const name of ['last','echo','chorus','turbo','field']) t[name] = local(t[name]);
    for (const name in t.cool) t.cool[name] = local(t.cool[name]);
    t.freeUntil = t.free && t.free_until == null ? Number.MAX_SAFE_INTEGER : local(t.free_until);
    t.nextPulse = local(t.next_pulse);
    t.activeCount = t.active_count;
    t.ultimateCount = t.ultimate_count;
  }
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
  async create(difficulty, party, chapter = 0) {
    if (!Array.isArray(party?.ids) || party.ids.length!==3 || new Set(party.ids).size!==3)
      throw new ApiError(400,'NO_TEAM','请先选择三名不同角色');
    const body = { difficulty, mode:'story', chapter, party:{ ids:party.ids } };
    const data = await request('/games', { post:true, body, party:{ ...party, chapter } });
    if (!data.state?.tactics) throw new ApiError(502,'NO_TACTICS','服务器未返回战术状态');
    return data;
  },
  tactics: (game, type, target) => modify(game, type === 'pulse' ? 'pulse' : 'skill', { type, target }),
  debug: developer ? (game,command)=>modify(game,'debug',{command}) : null,
  active: () => request('/games/active'),
  get: (id,pin) => request(gamePath(id),{pin}),
  match: (game, p1, p2) => modify(game, 'match', { p1, p2 }),
  hint: game => modify(game, 'hint'),
  shuffle: game => modify(game, 'shuffle'),
  abandon: game => modify(game, 'abandon'),
  ranking: level => request('/ranking?difficulty=' + encodeURIComponent(level) + '&mode=story', { auth: false })
};
