// 在仓库根目录运行 node frontend/check-api.mjs [http://127.0.0.1:8000]
// 只访问本机测试服务。创建新的临时会话，不读取浏览器登录信息，不使用 Mock。
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { readBasic } from './http-contract.js';

function check(condition, message) {
  if (!condition) throw new Error(message);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 只读请求可能相隔一秒，单纯时间流逝不改变版本或棋盘。
const unchanged = (a,b) => ['game_id','difficulty','status','revision','score','hints_left','shuffles_left']
  .every(k=>a[k]===b[k]) && same(a.board,b.board);
const point = (board, p) => board[p.row][p.col];

export async function checkBackend(base = 'http://127.0.0.1:8000', log = console.log) {
  const url = new URL(base);
  check(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
    ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
    url.pathname === '/' && !url.search && !url.hash, '请提供本机测试服务根地址，不要附加 /api 或凭证');
  const name = 'link-' + randomUUID().slice(0, 8);
  const clients = [];
  let stage = '登录';
  async function send(client, method, path, body, status = 200, code) {
    const headers = {};
    if (client) headers.Authorization = 'Bearer ' + client.token;
    if (body) headers['Content-Type'] = 'application/json';
    const route = method + ' /api' + (path === '/games/active' ? path : path.replace(/^\/games\/[^/]+/, '/games/{id}'));
    let res;
    try {
      res = await fetch(url.origin + '/api' + path, {
        method, headers, body:JSON.stringify(body), redirect:'error', signal:AbortSignal.timeout(10000)
      });
    } catch {
      throw new Error(route + ' 无响应，请检查服务、地址或重定向');
    }
    const data = await res.json().catch(() => null);
    check(data, route + ' 未返回 JSON（HTTP ' + res.status + '），请检查静态路由是否拦截 /api');
    check(res.status === status, route + ' 预期 HTTP ' + status + '，收到 ' + res.status);
    if (code) {
      check(data.error?.code === code && typeof data.error.message === 'string',
        route + ' 预期 error.code 为 ' + code + ' 且含 message');
      return;
    }
    try {
      return readBasic(path, data, body);
    } catch (error) {
      throw new Error(route + ' · ' + error.message);
    }
  }

  async function runLevel(difficulty, size, primary, other) {
    stage = difficulty + ' 建局';
    const {state:start} = await send(primary,'POST','/games',{difficulty},201);
    const path = '/games/' + encodeURIComponent(start.game_id);
    const cells = start.board.flat();
    const types = new Set(cells);
    check(start.status === 'playing' && start.score === 0 && start.hints_left === 3 &&
      start.shuffles_left === 2 && start.remaining_seconds > 0 &&
      start.remaining_seconds <= (size === 6 ? 180 : 240), '初始分数、道具、时间或状态异常');
    check(!types.has(0) && types.size === size && [...types].every(id =>
      cells.filter(n => n === id).length % 2 === 0), '初始棋盘应铺满，种类数匹配难度，每种数量为偶数');
    await send(primary,'POST','/games',{difficulty},409,'ACTIVE_GAME_EXISTS');
    const {state:active} = await send(primary,'GET','/games/active');
    check(active && unchanged(active,start), '活动局无法恢复');
    await send(other,'GET',path,undefined,404,'GAME_NOT_FOUND');
    await send(other,'POST',path+'/hint',{revision:start.revision},404,'GAME_NOT_FOUND');
    check((await send(other,'GET','/games/active')).state === null, '同名玩家读到了对方的活动局');
    log('通过 · ' + difficulty + ' 建局、重复开局、刷新及同名会话隔离');

    stage = difficulty + ' 提示与版本冲突';
    await send(primary,'POST',path+'/match',{
      p1:{row:-1,col:0},p2:{row:0,col:0},revision:start.revision
    },400,'INVALID_INPUT');
    check(unchanged((await send(primary,'GET',path)).state,start), '越权或越界操作改变了对局');
    const {pair, state:hint} = await send(primary,'POST',path+'/hint',{revision:start.revision});
    check(hint.revision === start.revision+1 && hint.hints_left === 2 && hint.shuffles_left === 2 &&
      hint.score === 0 && same(hint.board,start.board), '提示扣次、棋盘或 revision 不正确');
    await send(primary,'POST',path+'/shuffle',{revision:start.revision},409,'REVISION_CONFLICT');
    const {state:afterConflict} = await send(primary,'GET',path);
    check(unchanged(afterConflict,hint), '旧版本请求改变了对局');

    stage = difficulty + ' 配对';
    const [p1,p2] = pair;
    check((p1.row!==p2.row || p1.col!==p2.col) && point(start.board,p1)===point(start.board,p2),
      '提示需返回两个不同位置的同类图案');
    const i = cells.findIndex(id => id !== point(start.board,p1));
    const miss = await send(primary,'POST',path+'/match',{
      p1,p2:{row:Math.floor(i/size),col:i%size},revision:hint.revision
    });
    check(!miss.matched && unchanged(miss.state,hint), '异类配对应返回 matched=false，状态版本不变');
    const hit = await send(primary,'POST',path+'/match',{p1,p2,revision:hint.revision});
    const cleared = hit.state;
    check(hit.matched && cleared.score === 100 && cleared.revision === hint.revision+1 &&
      cleared.hints_left === 2 && cleared.shuffles_left === 2 &&
      pair.every(p=>point(cleared.board,p)===0) && cleared.board.flat().filter(Boolean).length === cells.length-2,
      '提示配对后应消掉两个端点，增加 100 分且不扣重排');
    log('通过 · ' + difficulty + ' 非法坐标拒绝、提示、旧版本拒绝、错误配对与成功配对');

    stage = difficulty + ' 重排与放弃';
    const {state:shuffled} = await send(primary,'POST',path+'/shuffle',{revision:cleared.revision});
    check(shuffled.shuffles_left === 1 && shuffled.hints_left === 2 && shuffled.score === 100 &&
      shuffled.revision === cleared.revision+1 && pair.every(p=>point(shuffled.board,p)===0) &&
      same(shuffled.board.flat().sort(),cleared.board.flat().sort()), '重排后空位、图案数量、得分或扣次异常');
    const {state:end} = await send(primary,'POST',path+'/abandon',{revision:shuffled.revision});
    check(end.status === 'lost' && end.revision === shuffled.revision+1 &&
      (await send(primary,'GET','/games/active')).state === null, '放弃后仍有活动局或版本错误');
    await send(primary,'POST',path+'/hint',{revision:end.revision},409,'GAME_FINISHED');
    check(unchanged((await send(primary,'GET',path)).state,end), '按原局 ID 查回的终局与放弃结果不一致');
    const {items} = await send(null,'GET','/ranking?difficulty='+difficulty);
    check(!items.some(row=>row.nickname===name), '放弃的测试对局不应上榜');
    check(items.every((row,i) => row.rank === i+1 && (!i || items[i-1].score > row.score ||
      (items[i-1].score === row.score && items[i-1].elapsed_seconds <= row.elapsed_seconds))),
      '请检查排行榜名次、分数与用时排序');
    log('通过 · ' + difficulty + ' 重排、放弃、终局只读与公开排行榜');
  }

  // 即使中途断言失败，也逐一尝试注销本次创建的会话。绝不打印凭证和响应正文。
  let failure;
  try {
    for (let i=0;i<2;i++) clients.push(await send(null,'POST','/login',{nickname:name}));
    check(clients.every(client=>client.nickname===name), '登录返回的昵称不一致');
    check(clients[0].token !== clients[1].token, '两次同名登录必须创建不同会话');
    await runLevel('easy',6,clients[0],clients[1]);
    await runLevel('normal',8,clients[1],clients[0]);
  } catch (error) {
    failure = new Error(stage + ' · ' + error.message);
  }
  for (const client of clients) {
    try {
      await send(client,'POST','/logout');
      await send(client,'GET','/games/active',undefined,401,'UNAUTHORIZED');
    } catch (error) {
      log('请核对本轮临时会话是否已撤销');
      failure ??= error;
    }
  }
  if (failure) throw failure;
  log('通过 · 退出后旧会话返回 401');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkBackend(process.argv[2]).then(() => console.log('PASS · 基础 HTTP 两种难度均通过'))
    .catch(error => {
      console.error('FAIL · ' + (error.code === 'ERR_INVALID_URL' ? '服务地址格式错误' : error.message));
      process.exitCode = 1;
    });
}
