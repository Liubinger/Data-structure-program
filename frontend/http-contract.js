// 仅检查基础 HTTP 响应能否安全地展示。不在客户端判路、计分或推断胜负。
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const uint = n => Number.isSafeInteger(n) && n >= 0;
const text = value => typeof value === 'string' && !!value.trim();
const fields = ['game_id', 'difficulty', 'board', 'status', 'score', 'remaining_seconds',
  'hints_left', 'shuffles_left', 'revision'];

function expect(ok, field) {
  if (!ok) throw new ApiError(502, 'BAD_RESPONSE', '服务器返回的 ' + field + ' 不符合接口约定');
}

function snapshot(raw) {
  expect(raw && text(raw.game_id), 'state.game_id');
  const size = raw.difficulty === 'easy' ? 6 : raw.difficulty === 'normal' ? 8 : 0;
  expect(size, 'state.difficulty');
  expect(['playing', 'won', 'lost'].includes(raw.status), 'state.status');
  for (const key of fields.slice(4)) expect(uint(raw[key]), 'state.' + key);
  expect(raw.remaining_seconds <= (size === 6 ? 180 : 240), 'state.remaining_seconds');
  expect(Array.isArray(raw.board) && raw.board.length === size &&
    raw.board.every(row => Array.isArray(row) && row.length === size && row.every(uint)), 'state.board');
  expect(new Set(raw.board.flat().filter(Boolean)).size <= size, 'state.board 图案种类');
  // 未获批的战术字段即使意外出现在响应中也不能激活本机的技能或计时分支。
  return Object.fromEntries(fields.map(key => [key, raw[key]]));
}

const samePoint = (a,b) => a.row === b.row && a.col === b.col;

function inRange(p, size, margin = 0) {
  return [p?.row, p?.col].every(n => Number.isInteger(n) && n >= -margin && n < size + margin);
}

export function readBasic(path, data, body) {
  if (path === '/login') {
    expect(text(data?.token) && text(data.nickname), 'token / nickname');
    return { token:data.token, nickname:data.nickname };
  }
  if (path === '/logout') {
    expect(data?.success === true, 'success');
    return { success:true };
  }
  if (path.startsWith('/ranking?')) {
    const level = new URLSearchParams(path.split('?')[1]).get('difficulty');
    expect(data?.difficulty === level && Array.isArray(data.items) && data.items.length <= 50, 'ranking');
    for (const row of data.items) {
      expect(uint(row?.rank) && row.rank > 0 && text(row.nickname) && uint(row.score) &&
        uint(row.elapsed_seconds), 'ranking.items');
    }
    return { difficulty:level, items:data.items };
  }
  if (path === '/games/active' && data?.state === null) return { state:null };
  const state = snapshot(data?.state);
  const size = state.board.length;
  if (path === '/games') expect(state.difficulty === body.difficulty, 'state.difficulty');
  const [, , id, action] = path.split('/');
  if (id && path !== '/games/active') expect(encodeURIComponent(state.game_id) === id, 'state.game_id');
  if (action) {
    // 一次提交只推进一个版本，未匹配且仍在进行的对局不写入。
    const unchanged = action === 'match' && data.matched === false && state.status === 'playing';
    expect(state.revision === body.revision + (unchanged ? 0 : 1), 'state.revision');
    if (action === 'abandon') expect(state.status === 'lost', 'state.status');
  }
  if (action === 'hint') {
    expect(Array.isArray(data.pair) && data.pair.length === 2 &&
      data.pair.every(p => inRange(p, size)) && !samePoint(...data.pair), 'pair');
    return { pair:data.pair, state };
  }
  if (action === 'match') {
    const { matched, path:points, reshuffled } = data;
    expect(typeof matched === 'boolean' && typeof reshuffled === 'boolean', 'matched / reshuffled');
    if (matched) {
      expect(Array.isArray(points) && points.length >= 2 && points.length <= 4 &&
        points.every((p,i) => inRange(p, size, i > 0 && i < points.length - 1 ? 1 : 0)), 'path');
      const [first,last] = [points[0],points.at(-1)];
      expect(samePoint(first,body.p1) && samePoint(last,body.p2), 'path 端点');
    } else expect(points === null && !reshuffled, 'path / reshuffled');
    return { matched, path:points, reshuffled, state };
  }
  return { state };
}
