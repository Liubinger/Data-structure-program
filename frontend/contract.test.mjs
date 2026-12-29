import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mockFetch } from './mock.js';

function storage() {
  const values=new Map();
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
globalThis.sessionStorage=storage();
globalThis.localStorage=storage();
globalThis.location={search:''};

test('基础 HTTP · 纯 GameState 开局、刷新续局、排行和错误恢复',async t=>{
  const calls=[];
  const state={game_id:'g1',difficulty:'easy',board:Array.from({length:6},()=>[1,1,2,2,3,3]),
    score:0,remaining_seconds:180,hints_left:3,shuffles_left:2,status:'playing',revision:0};
  const server=createServer(async(req,res)=>{
    let raw='';
    for await(const chunk of req) raw+=chunk;
    calls.push([req.method,req.url,raw && JSON.parse(raw),req.headers.authorization]);
    const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
    switch(req.url){
      case '/api/login': return reply(200,{token:'test',nickname:'测试'});
      case '/api/games': return reply(201,{state});
      case '/api/games/active': return reply(200,{state:{...state,remaining_seconds:165}});
      case '/api/ranking?difficulty=easy': return reply(200,{difficulty:'easy',items:[]});
      case '/api/games/g1/hint': return reply(409,{error:{code:'REVISION_CONFLICT'}});
      case '/api/games/unavailable': return reply(500,{error:{code:'INTERNAL_ERROR'}});
      case '/api/logout': return reply(200,{success:true});
      default: return reply(404,{error:{code:'GAME_NOT_FOUND'}});
    }
  });
  const original=fetch;
  t.after(()=>{globalThis.fetch=original;server.close();});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  location.origin='http://127.0.0.1:'+server.address().port;
  globalThis.fetch=(url,options)=>original(new URL(url,location.origin),options);
  const {api}=await import('./api.js');
  await api.login('测试');
  assert.deepEqual((await api.create('easy')).state,state);
  assert.deepEqual(calls.at(-1),['POST','/api/games',{difficulty:'easy'},'Bearer test']);
  const {api:reloaded}=await import('./api.js?reload');
  assert.deepEqual((await reloaded.active()).state,{...state,remaining_seconds:165});
  assert.deepEqual(calls.at(-1),['GET','/api/games/active','','Bearer test']);
  assert.equal(api.tactics,null);
  await assert.rejects(api.hint(state),{status:409,code:'REVISION_CONFLICT'});
  assert.deepEqual((await api.ranking('easy')).items,[]);
  assert.equal(calls.at(-1)[3],undefined);
  await assert.rejects(api.get('unknown'),{status:404});
  await assert.rejects(api.get('unavailable'),{status:500});
  await api.logout();
  await assert.rejects(api.active(),{status:401});
});

test('本机槽位 · 编队、好感、奖励去重、战绩与会话隔离',async()=>{
  const p=await import('./skills.js');
  p.loadSlot('1');
  assert.equal(p.confirmTeam(['anon','anon','taki']),false);
  assert.ok(p.confirmTeam(['taki','anon','tomori']));
  for(let i=0;i<3;i++){
    const game={status:'won',game_id:i};
    p.battle(game);
    p.trackPair(true,4);
    p.settle(game);
    p.settle(game);
    p.answer('anon');
    p.answer('anon');
  }
  p.resetParty();
  p.loadSlot('2');
  assert.equal(p.profile.wins,0);
  p.loadSlot('1');
  assert.equal(p.profile.run,undefined);
  assert.equal(p.profile.wins,3);
  assert.equal(p.profile.stats.anon.best,4);
  assert.equal(p.love('anon'),9);
  assert.ok(p.profile.awards.combo);
  assert.deepEqual(p.setup(),{ids:['taki','anon','tomori'],upgraded:true});
});

test('旧编队、好感、战绩和进行中的角色 ID 一起迁移到祥子', async()=>{
  const legacy = {
    team:['deepseek','anon','tomori'], wins:3, affection:{deepseek:10},
    stats:{deepseek:{games:4,wins:3,best:6}}
  };
  localStorage.setItem('link.party.live.album.1.3',JSON.stringify(legacy));
  sessionStorage.setItem('link.party.live',JSON.stringify({...legacy,run:{ids:legacy.team,gains:{deepseek:2}}}));
  const p=await import('./skills.js?migration');
  assert.equal(p.profile.run.ids[0],'sakiko');
  assert.equal(p.profile.run.gains.sakiko,2);
  p.loadSlot('3');
  assert.equal(p.team()[0].name,'丰川祥子');
  assert.equal(p.love('sakiko'),10);
  assert.equal(p.profile.stats.sakiko.best,6);
  assert.equal(p.setup().upgraded,true);
});

test('八人语音索引匹配角色，祥子主线和支线均有本机录音',async()=>{
  const fs=await import('node:fs');
  const {roster,byId}=await import('./characters.js?v=saki1');
  const {chapters,greetings}=await import('./chapters.js?v=saki1');
  const root=new URL('./audio/voices/',import.meta.url);
  const voices=JSON.parse(fs.readFileSync(new URL('manifest.json',root)));
  assert.deepEqual(Object.keys(voices).sort(),roster.map(c=>c.id).sort());
  const files=Object.values(voices.sakiko).flat();
  assert.equal(new Set(files).size,files.length);
  for(const file of files) assert.ok(file.startsWith('sakiko/') && fs.statSync(new URL(file,root)).size>0);
  const lines=[greetings.sakiko,...byId.sakiko.dialogue.slice(1)];
  for(const c of chapters) {
    for(const [id,text] of [...c.intro,...c.end,...c.choices.map(choice=>choice.slice(1))]) {
      if(id==='sakiko') lines.push(text);
    }
  }
  const {exchanges,second}=await import('./chapters.js');
  for(const c of roster) {
    const required=[greetings[c.id],...second[c.id].slice(1),...c.dialogue.slice(1)];
    for(const ch of chapters) {
      if(ch.lead===c.id) required.push(...ch.branches||[]);
      for(const [id,t] of [...ch.intro,...ch.end,...ch.choices.map(v=>v.slice(1))]) if(id===c.id) required.push(t);
    }
    for(const exchange of exchanges) for(const [id,t] of exchange.slice(1)) if(id===c.id) required.push(t);
    for(const t of required) assert.ok(voices[c.id]['line:'+t],t);
    for(const f of Object.values(voices[c.id]).flat())assert.ok(fs.statSync(new URL(f,root)).size>0);
  }
  for(const line of lines) assert.ok(voices.sakiko['line:'+line],line);
});

test('旧版无编队对局不恢复，旧成绩不会混入剧情排行',async()=>{
  const scores=[{level:'easy',nickname:'旧成绩',score:3000},
    {level:'easy',mode:'story',nickname:'剧情成绩',score:1800,elapsed_seconds:60}];
  sessionStorage.setItem('link.mock',JSON.stringify({scores,state:{status:'playing',board:[[1,1]]}}));
  const res=await mockFetch('/api/ranking?difficulty=easy&mode=story',{method:'GET'});
  assert.deepEqual((await res.json()).items.map(s=>s.nickname),['剧情成绩']);
  const stored=JSON.parse(sessionStorage.getItem('link.mock'));
  assert.equal(stored.state,undefined);
  assert.deepEqual(stored.scores,scores);
});

test('游戏入口覆盖所有本地模块，禁止依赖单独锁定旧版脚本',async()=>{
  const {readFileSync,readdirSync}=await import('node:fs');
  const dir=new URL('./',import.meta.url);
  const html=readFileSync(new URL('story.html',dir),'utf8');
  const files=readdirSync(dir).filter(file=>file.endsWith('.js')).sort();
  const modules=JSON.parse(html.match(/const modules = (\[.*?\]);/)[1]);
  assert.deepEqual(modules.sort(),files);
  for(const file of files){
    assert.doesNotMatch(readFileSync(new URL(file,dir),'utf8'),/\.js\?v=/,file);
  }
});

test('联网局刷新后找回终局或空状态，不自动重开、不重发写请求',async t=>{
  const {api,session}=await import('./api.js');
  const state={game_id:'g-1',difficulty:'easy',board:Array.from({length:6},()=>[1,2,3,4,5,6]),
    score:0,remaining_seconds:180,hints_left:3,shuffles_left:2,status:'playing',revision:0};
  sessionStorage.setItem('link.session',JSON.stringify({nickname:'测试',token:'fixture'}));
  t.after(()=>sessionStorage.removeItem('link.session'));
  const calls=[];
  const replies=[
    Response.json({state},{status:201}),
    Response.json({state:null}),
    Response.json({state:{...state,status:'lost',remaining_seconds:0,revision:1}}),
    Response.json({state:null}),
    Response.json({error:{code:'GAME_NOT_FOUND'}},{status:404}),
    Response.json({error:{code:'UNAUTHORIZED'}},{status:401})
  ];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push([url,options.method]);
    return replies.shift();
  });
  await api.create('easy');
  assert.equal(session().lastGame,'g-1');
  const {api:reloaded}=await import('./api.js?restoreFinished');
  assert.equal((await reloaded.resume()).status,'lost');
  assert.equal(await reloaded.resume(),null);
  await assert.rejects(reloaded.active(),{status:401});
  assert.equal(session(),null);
  assert.deepEqual(calls.map(([url])=>url),['/api/games','/api/games/active','/api/games/g-1',
    '/api/games/active','/api/games/g-1','/api/games/active']);
  assert.equal(calls.filter(([,method])=>method==='POST').length,1);
});

test('基本响应只读取标准字段，保留非连续图案 ID，不修改原盘', async t=>{
  const { api,tilePalette }=await import('./api.js');
  sessionStorage.setItem('link.session',JSON.stringify({nickname:'测试',token:'fixture'}));
  t.after(()=>sessionStorage.removeItem('link.session'));
  const initial={game_id:'g2',difficulty:'easy',board:Array.from({length:6},()=>[1,9,17,22,45,99]),
    score:0,remaining_seconds:180,hints_left:3,shuffles_left:2,status:'playing',revision:0,
    cheats:{time:true},tactics:{steps:0},challenge:{kind:'training'}};
  t.mock.method(globalThis,'fetch',async ()=>Response.json({state:initial}));
  const {state}=await api.active();
  assert.deepEqual(state.board,initial.board);
  assert.deepEqual(state.board[0].map(tilePalette(state)),[1,2,3,4,5,6]);
  for (const key of ['tactics','challenge','cheats']) assert.equal(key in state,false);
  initial.board.forEach(row=>row[0]=0);
  const {state:next}=await api.active();
  assert.deepEqual(next.board[0].slice(1).map(tilePalette(next)),[2,3,4,5,6]);
});

test('损坏会话、静态预览误接与未认证的榜单错误可恢复', async t=>{
  const { api,session }=await import('./api.js');
  sessionStorage.setItem('link.session','{');
  assert.equal(session(),null);
  const replies=[
    new Response('<html>404</html>',{status:404}),
    Response.json({nickname:'玩家'}),
    Response.json({error:{code:'UNAUTHORIZED'}},{status:401}),
    Response.json({}),
  ];
  t.mock.method(globalThis,'fetch',async ()=>replies.shift());
  await assert.rejects(api.login('玩家'),{code:'NO_API'});
  await assert.rejects(api.login('玩家'),{code:'BAD_RESPONSE'});
  assert.equal(session(),null);
  sessionStorage.setItem('link.session',JSON.stringify({nickname:'玩家',token:'fixture'}));
  t.after(()=>sessionStorage.removeItem('link.session'));
  await assert.rejects(api.ranking('easy'),{status:401});
  assert.equal(session().nickname,'玩家');
  await assert.rejects(api.active(),{code:'BAD_RESPONSE'});
});

test('基础契约允许外围拐点，拒绝缺失状态、越界端点和错误类型', async()=>{
  const {readBasic}=await import('./http-contract.js');
  const state={game_id:'g3',difficulty:'easy',board:Array.from({length:6},()=>[1,2,3,4,5,6]),
    score:100,remaining_seconds:165,hints_left:3,shuffles_left:2,status:'playing',revision:1};
  const body={p1:{row:0,col:0},p2:{row:0,col:5},revision:0};
  const path=[body.p1,{row:-1,col:0},{row:-1,col:5},body.p2];
  const read=patch=>readBasic('/games/g3/match',{state,path,matched:true,reshuffled:false,...patch},body);
  assert.deepEqual(read({}).path,path);
  for(const patch of [{path:null},{path:path.slice(0,3)},{path:[body.p1,{row:-2,col:0},body.p2]},
    {state:null},{state:{...state,revision:0}},{state:{...state,remaining_seconds:999}},{state:{...state,revision:'1'}},{state:{...state,board:[[0,0]]}},
    {state:{...state,game_id:'other'}},{matched:'true'},{reshuffled:null}]) {
    assert.throws(()=>read(patch),{code:'BAD_RESPONSE'});
  }
  for (const second of [body.p1,{row:6,col:0}]) {
    assert.throws(()=>readBasic('/games/g3/hint',{state,pair:[body.p1,second]},body),{code:'BAD_RESPONSE'});
  }
});

test('当前编队或演示缓存损坏时仍可登录，不清除完整的长期槽位',async t=>{
  const local='link.party.live.album.1.2';
  const data={team:['taki','anon','tomori'],affection:{anon:7},wins:1};
  localStorage.setItem(local,JSON.stringify(data));
  t.after(()=>{
    localStorage.removeItem(local);
    sessionStorage.removeItem('link.mock');
    sessionStorage.removeItem('link.party.live');
  });
  sessionStorage.setItem('link.party.live','{');
  sessionStorage.setItem('link.mock','bad');
  const skills=await import('./skills.js?corrupt');
  assert.deepEqual(skills.team().map(c=>c.id),['anon','tomori','taki']);
  assert.deepEqual(skills.readSlot('2'),data);
  const reply=await mockFetch('/api/login',{method:'POST',body:JSON.stringify({nickname:'测试'})});
  assert.equal(reply.status,200);
  assert.equal((await reply.json()).nickname,'测试');
});

test('八人头像、立绘、表情和可切换服装均可从前端目录读取', async ()=>{
  const {cast}=await import('./chapters.js');
  const {statSync}=await import('node:fs');
  const pictures=new Set(['./assets/cast/anon-alt-full.png','./assets/cast/tomori-alt-full.png']);
  for (const c of Object.values(cast)) {
    for (const path of [c.avatar,c.portrait,...Object.values(c.expressions)]) {
      assert.ok(path.startsWith('./assets/cast/'));
      pictures.add(path.split(/[?#]/)[0]);
    }
  }
  for (const path of pictures) assert.ok(statSync(new URL(path,import.meta.url)).size>0,path);
});

test('同版本成功、跳版本或失败扣版本的写响应均不能覆盖当前盘',async ()=>{
  const {readBasic}=await import('./http-contract.js');
  const state={game_id:'revision',difficulty:'easy',board:Array.from({length:6},()=>[1,2,3,4,5,6]),
    score:0,remaining_seconds:130,hints_left:2,shuffles_left:2,status:'playing',revision:3};
  const body={p1:{row:0,col:0},p2:{row:0,col:1},revision:3};
  const miss={matched:false,path:null,reshuffled:false,state};
  const url='/games/revision/';
  assert.equal(readBasic(url+'match',miss,body).state.revision,3);
  const next={...state,revision:4,shuffles_left:1};
  assert.equal(readBasic(url+'shuffle',{state:next},body).state.revision,4);
  for (const [action,response] of [
    ['match',{...miss,state:next}],['shuffle',{state}],['shuffle',{state:{...next,revision:5}}],
    ['abandon',{state:next}]
  ]) assert.throws(()=>readBasic(url+action,response,body),{code:'BAD_RESPONSE'});
});
