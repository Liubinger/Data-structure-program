// 三个入口和开发者模式各自保存会话。所有联网对局都遵守基础 HTTP 契约。
import { ApiError, readBasic } from './http-contract.js';
export { ApiError };
import { demo, developer, readSessionRecord } from './mode.js';
const key = developer ? 'link.devSession' : demo ? 'link.demoSession' :
  globalThis.location?.pathname?.endsWith('/story.html') ? 'link.storySession' : 'link.session';
export function session() {
  const value = readSessionRecord(key);
  if (typeof value?.token === 'string' && value.token.trim() &&
      typeof value.nickname === 'string' && value.nickname.trim()) {
    if (typeof value.lastGame !== 'string') delete value.lastGame;
    return value;
  }
  sessionStorage.removeItem(key);
  return null;
}

// 只保存续局所需的 ID 和图案顺序。刷新后即便某类图案已清空，其余图案也不换脸。
function remember(state, abandoned) {
  const user = session();
  if (!user) return;
  if (abandoned) {
    delete user.lastGame;
    delete user.types;
  } else {
    if (user.lastGame !== state.game_id) {
      user.lastGame = state.game_id;
      user.types = [...new Set(state.board.flat().filter(Boolean))].sort((a,b)=>a-b);
    } else return;
  }
  sessionStorage.setItem(key, JSON.stringify(user));
}

export function tilePalette(state) {
  if (demo) return id => id;
  const user = session();
  const ids = user?.lastGame === state.game_id && Array.isArray(user.types) ? user.types : [];
  const present = [...new Set(state.board.flat().filter(Boolean))];
  const valid = ids.length <= state.board.length && new Set(ids).size === ids.length &&
    ids.every(id=>Number.isSafeInteger(id) && id>0) && present.every(id=>ids.includes(id));
  const types = valid ? ids : present.sort((a,b)=>a-b);
  // 常规 1..N 直接映射；非连续的大编号也要一一对应，不能用取余造成重图。
  if (types.every(id => id <= state.board.length)) return id => id;
  return id => types.indexOf(id) + 1;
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
    const send = demo ? (await import('./mock.js')).mockFetch : fetch;
    if (demo && party) options.party = party;
    if (demo && pin) options.pin = pin;
    response = await send('/api' + path, { ...options, signal: AbortSignal.timeout(10000) });
  } catch {
    throw new ApiError(0, 'NETWORK', '网络连接失败，请检查连接后重试');
  }

  if (auth && response.status === 401) sessionStorage.removeItem(key);
  const data = await response.json().catch(() => null);
  const missingApi = [404,405,501].includes(response.status) && !data?.error?.code;
  if (!demo && (missingApi || (!data && response.headers.get('content-type')?.includes('text/html')))) {
    throw new ApiError(response.status,'NO_API','当前地址没有提供 /api 服务。请使用后端地址，或选择 Mock剧情版。');
  }
  if (!response.ok) {
    const message = response.status >= 500 ? '服务器暂时不可用，请稍后重试' : data?.error?.message;
    throw new ApiError(response.status, data?.error?.code, (typeof message === 'string' && message) || '请求失败，请稍后重试');
  }
  if (!data) throw new ApiError(502, 'BAD_RESPONSE', '无法读取游戏数据');
  if (demo) return data;
  const result = readBasic(path, data, body);
  if (result.state) remember(result.state, path.endsWith('/abandon') && post);
  return result;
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
    if (!demo) return request('/games', { post:true, body:{ difficulty } });
    if (!Array.isArray(party?.ids) || party.ids.length!==3 || new Set(party.ids).size!==3)
      throw new ApiError(400,'NO_TEAM','请先选择三名不同角色');
    const body = { difficulty, mode:'story', chapter, party:{ ids:party.ids } };
    const data = await request('/games', { post:true, body, party:{ ...party, chapter } });
    if (!data.state?.tactics) throw new ApiError(502,'NO_TACTICS','服务器未返回战术状态');
    return data;
  },
  tactics: demo ? (game, type, target) => modify(game, type === 'pulse' ? 'pulse' : 'skill', { type, target }) : null,
  debug: developer ? (game,command)=>modify(game,'debug',{command}) : null,
  // /active 不含终局。刷新时用本标签页上次确认的 ID 找回结算，不代玩家开局。
  async resume() {
    const {state} = await api.active();
    const id = session()?.lastGame;
    if (state || !id || demo) return state;
    try {
      return (await api.get(id)).state;
    } catch (error) {
      if (error.status !== 404 || error.code === 'NO_API') throw error;
      return null;
    }
  },
  active: () => request('/games/active'),
  get: (id,pin) => request(gamePath(id),{pin}),
  match: (game, p1, p2) => modify(game, 'match', { p1, p2 }),
  hint: game => modify(game, 'hint'),
  shuffle: game => modify(game, 'shuffle'),
  abandon: game => modify(game, 'abandon'),
  ranking: level => request('/ranking?difficulty=' + encodeURIComponent(level) + (demo ? '&mode=story' : ''), { auth: false })
};
