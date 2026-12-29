import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { checkBackend } from './check-api.mjs';

// 手写 HTTP 测试样例，只回放约定顺序的响应。没有调用游戏引擎或前端 Mock。
function exchange(level, size, token, other) {
  const board = Array.from({length:size}, () => Array.from({length:size},(_,i)=>i+1));
  const start = {game_id:level, difficulty:level, board, score:0, remaining_seconds:170,
    hints_left:3, shuffles_left:2, status:'playing', revision:0};
  const game = '/games/'+level;
  const hint = {...start, hints_left:2, revision:1};
  const pair = [{row:0,col:0},{row:1,col:0}];
  const hit = {...hint, board:structuredClone(board), score:100, revision:2};
  hit.board[0][0] = hit.board[1][0] = 0;
  const shuffle = {...hit, board:structuredClone(hit.board),shuffles_left:1,revision:3};
  shuffle.board[2].reverse();
  return [
    ['POST','/games',token,201,{state:start}],
    ['POST','/games',token,409,'ACTIVE_GAME_EXISTS'],
    ['GET','/games/active',token,200,{state:start}],
    ['GET',game,other,404,'GAME_NOT_FOUND'],
    ['POST',game+'/hint',other,404,'GAME_NOT_FOUND'],
    ['GET','/games/active',other,200,{state:null}],
    ['POST',game+'/match',token,400,'INVALID_INPUT'],
    ['GET',game,token,200,{state:start}],
    ['POST',game+'/hint',token,200,{state:hint,pair}],
    ['POST',game+'/shuffle',token,409,'REVISION_CONFLICT'],
    ['GET',game,token,200,{state:hint}],
    ['POST',game+'/match',token,200,{state:hint,matched:false,path:null,reshuffled:false}],
    ['POST',game+'/match',token,200,{state:hit,matched:true,path:pair,reshuffled:false}],
    ['POST',game+'/shuffle',token,200,{state:shuffle}],
    ['POST',game+'/abandon',token,200,{state:{...shuffle,status:'lost',revision:4}}],
    ['GET','/games/active',token,200,{state:null}],
    ['POST',game+'/hint',token,409,'GAME_FINISHED'],
    ['GET',game,token,200,{state:{...shuffle,status:'lost',revision:4}}],
    ['GET','/ranking?difficulty='+level,null,200,{difficulty:level,items:[]}]
  ];
}

async function replay(t, trace) {
  const server = createServer(async(req,res)=>{
    let raw='';
    for await (const chunk of req) raw+=chunk;
    const [method,path,token,status,data]=trace.shift()??[];
    const valid = method===req.method && '/api'+path===req.url &&
      (token?'Bearer '+token:undefined)===req.headers.authorization;
    res.writeHead(valid?status:500,{'Content-Type':'application/json'});
    if(!valid) return res.end('{}');
    if (path==='/login') return res.end(JSON.stringify({token:data,nickname:JSON.parse(raw).nickname}));
    res.end(JSON.stringify(typeof data==='string'?{error:{code:data,message:'test'}}:data));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  return 'http://127.0.0.1:'+server.address().port;
}

const logins = () => ['a','b'].map(token=>['POST','/login',null,200,token]);
const exits = () => ['a','b'].flatMap(token=>[
  ['POST','/logout',token,200,{success:true}],['GET','/games/active',token,401,'UNAUTHORIZED']
]);

test('联调脚本按基础契约检查两种难度、版本与同名会话隔离',async t=>{
  const trace = [...logins(),...exchange('easy',6,'a','b'),...exchange('normal',8,'b','a'),...exits()];
  const base = await replay(t,trace);
  const lines = [];
  await checkBackend(base,line=>lines.push(line));
  assert.equal(trace.length,0);
  assert.equal(lines.length,7);
  assert.match(lines.at(-1),/401/);
});

test('联调脚本识别冲突导致的错误扣次，失败后仍撤销两个会话',async t=>{
  const cases = exchange('easy',6,'a','b');
  const first = cases.slice(0, cases.findIndex(row=>row[4]==='REVISION_CONFLICT')+2);
  first.at(-1)[4].state = {...first.at(-1)[4].state, shuffles_left:1};
  const trace = [...logins(),...first,...exits()];
  await assert.rejects(checkBackend(await replay(t,trace),()=>{}),/旧版本请求改变了对局/);
  assert.equal(trace.length,0);
});

test('联调脚本报告具体失败路由，不输出响应或凭证',async t=>{
  const first = exchange('easy',6,'a','b').slice(0,3);
  first.at(-1)[4] = {state:{game_id:'secret-id',private:'secret'}};
  const trace = [...logins(),...first,...exits()];
  await assert.rejects(checkBackend(await replay(t,trace),()=>{}),error=>{
    assert.match(error.message,/GET \/api\/games\/active.*state.difficulty/);
    assert.doesNotMatch(error.message,/secret|Bearer/);
    return true;
  });
  assert.equal(trace.length,0);
});

test('联调脚本仅连接本地根地址',async()=>{
  for(const base of ['https://example.com','http://127.0.0.1/api','http://localhost/?mock=1']) {
    await assert.rejects(checkBackend(base),/根地址/);
  }
});
