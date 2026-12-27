import { obstacles } from './obstacles.js';
import { deal, advanceShuffle, stars, rhythm, report } from './challenge.js';
import { initBattle, tacticalPlay, expire } from './mock-tactics.js';
const durations = { easy:180, normal:240, hard:225 };
import { developer, readSessionRecord } from './mode.js';
import { currentId } from './characters.js';
const dbKey = developer ? 'link.devMock' : 'link.mock';
function load() {
  const db = readSessionRecord(dbKey) || {};
  if (!Array.isArray(db.scores)) db.scores = [];
  // 不把旧版无编队的棋盘当成剧情局，也不覆盖本机角色存档。
  const t = db.state?.tactics;
  if (db.state && !t) {
    delete db.state;
    sessionStorage.setItem(dbKey, JSON.stringify(db));
  }
  if (t?.ids) t.ids = t.ids.map(currentId);
  const s=db.state;
  if(s?.status==='playing' && s.interval==null){
    s.interval=s.board.length===10?2:s.board.length===8?3:5;
    s.nextShuffle=Date.now()+s.interval*1000;
    sessionStorage.setItem(dbKey,JSON.stringify(db));
  }
  return db;
}
const save = db => sessionStorage.setItem(dbKey, JSON.stringify(db));
const reply = (data, status = 200) => Response.json(data, { status });
const error = (status, code, message) => reply({ error: { code, message } }, status);
const conflict = (code, msg) => error(409, code, msg);
const badInput = () => error(400, 'INVALID_INPUT', '参数有误');

// 手机通过局域网 HTTP 预览时，浏览器可能不提供 randomUUID。
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  byte => byte.toString(16).padStart(2, '0')).join('');

function ranking(db, level) {
  const items = db.scores.filter(item => item.level === level && item.mode === 'story')
    .sort((a, b) => b.score - a.score || a.elapsed_seconds - b.elapsed_seconds)
    .slice(0, 50).map(({ nickname, score, elapsed_seconds }, i) => ({
      rank: i + 1, nickname, score, elapsed_seconds
    }));
  return reply({ difficulty: level, items });
}

function start(db, difficulty, party) {
  const initial=deal(difficulty,party?.challenge,party?.ids[0]);
  const {seconds,interval}=initial.challenge;
  db.started=Date.now();
  db.deadline=db.started+seconds*1000;
  db.state={
    game_id:randomId(), difficulty, score:0, remaining_seconds:seconds,status:'playing',
    hints_left:3,shuffles_left:2,revision:0,interval,nextShuffle:interval?db.started+interval*1000:0,
    board:initial.board
  };
  db.state.mode='story';
  db.state.chapter=party.chapter??0;
  db.state.challenge=initial.challenge;
  db.state.tactics=initBattle(party,initial.board.length);
  db.state.tactics.steps=initial.challenge.steps;
  if(initial.challenge.kind==='training')db.state.cheats={time:true,steps:true};
  obstacles(db.state,'start');
  save(db);
  return reply({ state: db.state }, 201);
}

function tick(db, sync, pin) {
  const s = db.state;
  if (s?.status !== 'playing') return;
  if (s.cheats?.time && (developer || s.challenge?.kind==='training')) db.deadline=Date.now()+s.remaining_seconds*1000;
  if (s.tactics) s.elapsed = Math.floor((Date.now()-db.started)/1000);
  s.remaining_seconds = Math.max(0, Math.ceil((db.deadline - Date.now()) / 1000));
  if (sync && s.remaining_seconds && s.nextShuffle && Date.now()>=s.nextShuffle) {
    if(advanceShuffle(s,Date.now(),pin))obstacles(s,'auto');
    save(db);
  }
  if (!s.remaining_seconds) {
    expire(db,Date.now());
    if(s.status==='lost' && s.challenge)s.report=report(s);
    s.revision++;
    save(db);
  }
}

function record(db) {
  if (developer || (db.state.challenge && db.state.challenge.kind!=='story')) return;
  const { difficulty: level, score } = db.state;
  const elapsed = Math.floor((Date.now()-db.started)/1000);
  const mode = 'story';
  const best = db.scores.find(s => s.mode === mode && s.player === db.player && s.level === level);
  if (best && (best.score > score || (best.score === score && best.elapsed_seconds <= elapsed))) return;
  db.scores = db.scores.filter(s => s !== best);
  db.scores.push({ mode, level, player: db.player, nickname: db.nickname, score, elapsed_seconds: elapsed });
}

function play(db, action, body) {
  const { state } = db;
  if (state.status !== 'playing') return conflict('GAME_FINISHED', '本局已结束');
  if (body.revision !== state.revision) return conflict('REVISION_CONFLICT', '游戏状态已更新');
  if (developer && action==='debug') {
    const t=state.tactics;
    const flags=state.cheats ??= {};
    switch(body.command) {
      case 'time': case 'steps': flags[body.command]=!flags[body.command]; break;
      case 'cool': t.noCooldown=!t.noCooldown; if(t.noCooldown)t.cool={active:0,ultimate:0}; break;
      case 'energy': t.energy=100; t.ultimate=60; break;
      case 'win': state.board=state.board.map(row=>row.map(()=>0));state.status='won';state.stars=3;break;
      case 'lose': state.status='lost';state.remaining_seconds=0;break;
      default:return badInput();
    }
    if(state.status!=='playing')state.report=report(state);
    state.revision++;
    save(db);
    return reply({state});
  }
  const response = tacticalPlay(db, action, body);
  if (typeof response === 'string') return conflict('TACTIC_REJECTED', response);

  if(action==='shuffle'||(action==='match'&&response.matched)||
    ((action==='skill'||action==='pulse')&&!state.tactics.forecast.length))delete state.hintLock;
  rhythm(state,action,body,response);
  obstacles(state,action);
  if(state.status!=='playing' && state.challenge)state.report=report(state);
  if (state.status === 'won') {
    if(state.challenge) state.stars=stars(state);
    record(db);
  }
  state.revision++;
  save(db);
  return reply({ ...response, state });
}

export async function mockFetch(url, options) {
  await new Promise(resolve => setTimeout(resolve, 75));
  const { pathname, searchParams } = new URL(url, location.origin);
  const db = load();
  const post = options.method === 'POST';
  const body = JSON.parse(options.body || '{}');
  if (pathname === '/api/ranking' && !post) {
    const level = searchParams.get('difficulty');
    return Object.hasOwn(durations,level) ? ranking(db, level) : badInput();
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
  tick(db,!post,options.pin);
  const { state } = db;
  if (pathname === '/api/games' && post) {
    if (!Object.hasOwn(durations,body.difficulty)) return badInput();
    if (state?.status === 'playing') return conflict('ACTIVE_GAME_EXISTS', '已有进行中的游戏');
    if (!Array.isArray(options.party?.ids) || options.party.ids.length!==3 || new Set(options.party.ids).size!==3) return badInput();
    return start(db, body.difficulty, options.party);
  }
  if (pathname === '/api/games/active' && !post) {
    return reply({ state: state?.status === 'playing' ? state : null });
  }
  const [, , , id, action] = pathname.split('/');
  if (!state || state.game_id !== id) return error(404, 'GAME_NOT_FOUND', '找不到这局游戏');
  return post ? play(db, action, body) : reply({ state });
}
