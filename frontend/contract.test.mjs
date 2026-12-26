import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mockFetch } from './mock.js';
import { predict } from './mock-board.js';

function storage() {
  const values=new Map();
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
globalThis.sessionStorage=storage();
globalThis.localStorage=storage();
globalThis.location={search:''};

test('HTTP · 剧情编队、冲突、技能、通关及排行',async t=>{
  const calls=[];
  const server=createServer(async(req,res)=>{
    let raw='';
    for await(const chunk of req) raw+=chunk;
    if (req.url === '/api/games/unavailable') {
      res.writeHead(500);
      res.end('unavailable');
      return;
    }
    const body=JSON.parse(raw||'{}');
    calls.push([req.url,body]);
    const response=await mockFetch(req.url,{method:req.method,body:raw,party:body.party && {...body.party,chapter:body.chapter},
      headers:{Authorization:req.headers.authorization}});
    const data=await response.json();
    const tactics=data.state?.tactics;
    if(tactics) {
      for(const name of ['activeCount','ultimateCount','freeUntil','nextPulse']) {
        tactics[name.replace(/[A-Z]/g,c=>'_'+c.toLowerCase())]=tactics[name];
        delete tactics[name];
      }
      data.server_now_ms=Date.now();
    }
    res.writeHead(response.status,{'content-type':'application/json'});
    res.end(JSON.stringify(data));
  });
  const original=fetch;
  t.after(()=>{globalThis.fetch=original;server.close();});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  location.origin='http://127.0.0.1:'+server.address().port;
  globalThis.fetch=(url,opts)=>original(new URL(url,location.origin),opts);
  const {api}=await import('./api.js');
  await api.login('测试同学');
  const ids=['anon','tomori','taki'];
  await assert.rejects(api.create('easy'),{status:400});
  const practice=(await api.create('easy',{ids})).state;
  const hint=await api.hint(practice);
  await assert.rejects(api.shuffle(practice),{status:409});
  const match=await api.match(hint.state,...hint.pair);
  assert.ok(match.matched);
  await api.abandon(match.state);
  let {state}=await api.create('easy',{ids,upgraded:true},2);
  assert.deepEqual(calls.at(-1)[1],{difficulty:'easy',mode:'story',chapter:2,party:{ids}});
  assert.equal((await api.active()).state.game_id,state.game_id);
  assert.equal(state.chapter,2);
  for(let i=0;i<18;i++) {
    const [path]=predict(state.board,1);
    state=(await api.match(state,path[0],path.at(-1))).state;
    if(i===3) {
      state=(await api.tactics(state,'active')).state;
      assert.equal(state.tactics.activeCount,1);
      assert.equal(state.tactics.free,1);
    }
  }
  assert.equal(state.status,'won');
  assert.equal((await api.ranking('easy')).items[0].nickname,'测试同学');
  assert.equal((await api.ranking('normal')).items.length,0);
  assert.equal(calls.at(-1)[0],'/api/ranking?difficulty=normal&mode=story');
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
  const html=readFileSync(new URL('index.html',dir),'utf8');
  const files=readdirSync(dir).filter(file=>file.endsWith('.js')).sort();
  const modules=JSON.parse(html.match(/const modules = (\[.*?\]);/)[1]);
  assert.deepEqual(modules.sort(),files);
  for(const file of files){
    assert.doesNotMatch(readFileSync(new URL(file,dir),'utf8'),/\.js\?v=/,file);
  }
});
