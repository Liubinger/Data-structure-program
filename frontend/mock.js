import { initBattle, tacticalPlay, expire } from './mock-tactics.js';
// 仅用于静态演示。每个字母/数字是一组预录的配对，重复的水果可以属于不同组。
// via 指定转折点或外围方向，after 指定前置组。这里只回放样例，不模拟通用路径搜索。
const scenes = {
  easy: {
    rows: ['ABCDBA', 'EFCDGH', 'IJKKJL', 'EFMMGH', 'INOPQL', 'RNOPQR'],
    labels: 'ABCDEFGHIJKLMNOPQR',
    fruits: '123456123456216534',
    via: { A: 'top', B: 'top', E: 'left', H: 'right', I: 'left', L: 'right', R: 'bottom' },
    after: { F: 'J', G: 'J', J: 'K' }
  },
  normal: {
    rows: ['ABCDEBFA', 'GHCIJKFL', 'MHDIJKNL', 'GOPQERNS',
      'MOPTURVS', 'WXXTUYVZ', '122Q3Y4Z', '155W3664'],
    labels: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ123456',
    fruits: '12345675274348683324818765612751',
    via: { A: 'top', B: 'top', D: [{ row: 0, col: 2 }], G: 'left', M: 'left',
      W: [{ row: 5, col: 3 }], 4: [{ row: 7, col: 6 }] },
    after: { D: 'C', E: 'J', Q: 'T', W: 'XTQ', 4: '6' }
  }
};

// 同一组的位置固定，重排只轮换剩余组的图案，保留空格与数量。
function fixtures(scene, offset) {
  const grid = scene.rows.join('');
  const n = scene.rows.length;
  const point = i => ({ row: Math.floor(i / n), col: i % n });
  return [...scene.labels].map((label, i) => {
    const a = point(grid.indexOf(label));
    const b = point(grid.lastIndexOf(label));
    const turns = {
      top: [{ ...a, row: -1 }, { ...b, row: -1 }],
      bottom: [{ ...a, row: n }, { ...b, row: n }],
      left: [{ ...a, col: -1 }, { ...b, col: -1 }],
      right: [{ ...a, col: n }, { ...b, col: n }]
    };
    const via = scene.via[label];
    return { label, fruit: Number(scene.fruits[i]) + offset, pair: [a, b],
      path: [a, ...(Array.isArray(via) ? via : turns[via] || []), b], after: scene.after[label] || '' };
  });
}

const durations = { easy: 180, normal: 240 };
const dbKey = 'link.mock';
const load = () => JSON.parse(sessionStorage.getItem(dbKey)) || { scores: [] };
const save = db => sessionStorage.setItem(dbKey, JSON.stringify(db));
const reply = (data, status = 200) => Response.json(data, { status });
const error = (status, code, message) => reply({ error: { code, message } }, status);
const conflict = (code, msg) => error(409, code, msg);
const badInput = () => error(400, 'INVALID_INPUT', '参数有误');
const same = (a, b) => a.row === b.row && a.col === b.col;
// 手机通过局域网 HTTP 预览时，浏览器可能不提供 randomUUID。
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  byte => byte.toString(16).padStart(2, '0')).join('');

function ranking(db, level) {
  const names = ['橘子汽水', '小满', '青提冰', '夏日西瓜', '阿梨', '葡萄多多', '小松鼠', '一颗桃子'];
  const samples = names.map((nickname, i) => ({
    nickname, score: level === 'easy' ? 1800 : 3200,
    elapsed_seconds: (level === 'easy' ? 42 : 84) + i * 11
  }));
  const items = [...samples, ...db.scores.filter(item => item.level === level)]
    .sort((a, b) => b.score - a.score || a.elapsed_seconds - b.elapsed_seconds)
    .slice(0, 50).map(({ nickname, score, elapsed_seconds }, i) => ({
      rank: i + 1, nickname, score, elapsed_seconds
    }));
  return reply({ difficulty: level, items });
}

function start(db, difficulty, party) {
  const scene = scenes[difficulty];
  // 新一局切换插画组，方便预览全部 16 种素材。
  db.offset = db.offset === 0 ? 8 : 0;
  db.groups = fixtures(scene, db.offset);
  db.deadline = Date.now() + durations[difficulty] * 1000;
  db.state = {
    game_id: randomId(), difficulty,
    board: scene.rows.map(row => [...row].map(c => db.groups[scene.labels.indexOf(c)].fruit)),
    score: 0, remaining_seconds: durations[difficulty], status: 'playing',
    hints_left: 3, shuffles_left: 2, revision: 0
  };
  if (party) {
    db.started = Date.now();
    db.state.tactics = initBattle(party, scene.rows.length);
    delete db.groups;
  }
  save(db);
  return reply({ state: db.state }, 201);
}

function tick(db) {
  const s = db.state;
  if (s?.status !== 'playing') return;
  if (s.tactics) s.elapsed = Math.floor((Date.now()-db.started)/1000);
  s.remaining_seconds = Math.max(0, Math.ceil((db.deadline - Date.now()) / 1000));
  if (!s.remaining_seconds) {
    if (s.tactics) expire(db,Date.now());
    else s.status = 'lost';
    s.revision++;
    save(db);
  }
}

function record(db) {
  const { difficulty: level, score, remaining_seconds } = db.state;
  const elapsed = db.state.tactics ? Math.floor((Date.now()-db.started)/1000) : durations[level] - remaining_seconds;
  const best = db.scores.find(s => s.player === db.player && s.level === level);
  if (best && (best.score > score || (best.score === score && best.elapsed_seconds <= elapsed))) return;
  db.scores = db.scores.filter(s => s !== best);
  db.scores.push({ level, player: db.player, nickname: db.nickname, score, elapsed_seconds: elapsed });
}

function play(db, action, body) {
  const { groups, state } = db;
  if (state.status !== 'playing') return conflict('GAME_FINISHED', '本局已结束');
  if (body.revision !== state.revision) return conflict('REVISION_CONFLICT', '游戏状态已更新');
  if (state.tactics) {
    const response = tacticalPlay(db, action, body);
    if (typeof response === 'string') return conflict('TACTIC_REJECTED', response);
    if (state.status === 'won') record(db);
    state.revision++;
    save(db);
    return reply({ ...response, state });
  }
  const available = groups.filter(g => !groups.some(other => g.after.includes(other.label)));
  let result = {};
  switch (action) {
    case 'hint':
      if (!state.hints_left) return conflict('NO_HINTS', '提示已用完');
      result.pair = available[0].pair;
      state.hints_left--;
      break;
    case 'shuffle': {
      if (!state.shuffles_left) return conflict('NO_SHUFFLES', '重排已用完');
      const fruits = groups.map(g => g.fruit);
      groups.forEach((g, i) => {
        g.fruit = fruits[(i + 1) % fruits.length];
        for (const { row, col } of g.pair) state.board[row][col] = g.fruit;
      });
      state.shuffles_left--;
      break;
    }
    case 'match': {
      const { p1, p2 } = body;
      if (![p1, p2].every(p => Number.isInteger(p?.row) && Number.isInteger(p.col)
        && state.board[p.row]?.[p.col] !== undefined)) return badInput();
      const match = available.find(g => g.pair.some(p => same(p, p1))
        && g.pair.some(p => same(p, p2)) && !same(p1, p2));
      if (!match) return reply({ matched: false, path: null, reshuffled: false, state });
      result = { matched: true, path: same(p1, match.pair[0]) ? match.path : [...match.path].reverse(),
        reshuffled: false };
      db.groups = groups.filter(g => g !== match);
      for (const { row, col } of match.pair) state.board[row][col] = 0;
      state.score += 100;
      if (!db.groups.length) {
        state.status = 'won';
        record(db);
      }
      break;
    }
    case 'abandon':
      state.status = 'lost';
      break;
    default: return badInput();
  }
  state.revision++;
  save(db);
  return reply({ ...result, state });
}

export async function mockFetch(url, options) {
  await new Promise(resolve => setTimeout(resolve, 75));
  const { pathname, searchParams } = new URL(url, location.origin);
  const db = load();
  const post = options.method === 'POST';
  const body = JSON.parse(options.body || '{}');
  if (pathname === '/api/ranking' && !post) {
    const level = searchParams.get('difficulty');
    return Object.hasOwn(scenes, level) ? ranking(db, level) : badInput();
  }
  if (pathname === '/api/login' && post) {
    const nickname = body.nickname?.trim();
    if (!nickname || [...nickname].length > 20 || /\p{Cc}/u.test(nickname)) return badInput();
    const token = randomId();
    save({ scores: db.scores, token, nickname, player: randomId(), expires: Date.now() + 86400000 });
    return reply({ token, nickname });
  }
  if (!db.token || options.headers.Authorization !== 'Bearer ' + db.token || Date.now() >= db.expires) {
    return error(401, 'UNAUTHORIZED', '会话已过期');
  }
  if (pathname === '/api/logout' && post) {
    save({ scores: db.scores });
    return reply({ success: true });
  }
  tick(db);
  const { state } = db;
  if (pathname === '/api/games' && post) {
    if (!Object.hasOwn(scenes, body.difficulty)) return badInput();
    if (state?.status === 'playing') return conflict('ACTIVE_GAME_EXISTS', '已有进行中的游戏');
    return start(db, body.difficulty, options.party);
  }
  if (pathname === '/api/games/active' && !post) {
    return reply({ state: state?.status === 'playing' ? state : null });
  }
  const [, , , id, action] = pathname.split('/');
  if (!state || state.game_id !== id) return error(404, 'GAME_NOT_FOUND', '找不到这局游戏');
  return post ? play(db, action, body) : reply({ state });
}
