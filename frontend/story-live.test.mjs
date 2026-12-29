import test from 'node:test';
import assert from 'node:assert/strict';

test('后端+Mock剧情版只发送基础契约，续局无需战术状态，退出保留水果会话', async t => {
  globalThis.location = { pathname:'/story.html', search:'' };
  const store = new Map([['link.session','{"token":"fruit","nickname":"水果"}']]);
  globalThis.sessionStorage = {
    getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,v), removeItem:k=>store.delete(k)
  };
  const state = { game_id:'g1', difficulty:'easy', status:'playing', revision:3,
    board:Array.from({length:6},()=>[1,2,3,4,5,6]), remaining_seconds:162,
    hints_left:2, shuffles_left:1, score:0 };
  const calls = [];
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    calls.push([url,opts.method,opts.body && JSON.parse(opts.body),opts.headers.Authorization]);
    if(url==='/api/login') return Response.json({nickname:'玩家',token:'story'});
    if(url.startsWith('/api/ranking')) return Response.json({difficulty:'easy',items:[]});
    if(url==='/api/logout') return Response.json({success:true});
    if(url.endsWith('/hint')) return Response.json({pair:[{row:0,col:0},{row:1,col:0}],
      state:{...state,hints_left:1,revision:4}});
    return Response.json({state},{status:url==='/api/games'?201:200});
  });
  const {api,session} = await import('./api.js');
  assert.equal(session(),null);
  await api.login('玩家');
  assert.deepEqual((await api.create('easy',{ids:['anon','tomori','taki']},2)).state,state);
  assert.deepEqual((await api.active()).state,state);
  assert.equal(api.tactics,null);
  await api.hint(state);
  await api.ranking('easy');
  await api.logout();
  assert.deepEqual(calls,[
    ['/api/login','POST',{nickname:'玩家'},undefined],
    ['/api/games','POST',{difficulty:'easy'},'Bearer story'],
    ['/api/games/active','GET',undefined,'Bearer story'],
    ['/api/games/g1/hint','POST',{revision:3},'Bearer story'],
    ['/api/ranking?difficulty=easy','GET',undefined,undefined],
    ['/api/logout','POST',undefined,'Bearer story']
  ]);
  assert.equal(session(),null);
  assert.equal(JSON.parse(store.get('link.session')).token,'fruit');
});

import { initBattle, practiceCast, practiceMatch } from './mock-tactics.js';
import { roster } from './characters.js';

function runFor(leader) {
  const ids=[leader,...roster.map(c=>c.id).filter(id=>id!==leader).slice(0,2)];
  return {...initBattle({ids},6),practice:true,energy:60,ultimate:60};
}

test('正式剧情八人共 16 项主技能：6 项本机生效，10 项等待后端且无副作用',()=>{
  const outcomes={
    free:r=>r.free===1,double:r=>r.free===2,echo:r=>r.echo===19000,
    charge:r=>r.energy===72,turbo:r=>r.turbo===21000,
    shield:r=>r.shields===1
  };
  let enabled=0, locked=0;
  for(const actor of roster) for(const skill of [actor.activeSkill,actor.ultimateSkill]){
    const r=runFor(actor.id);
    r.shields=0;
    const before=structuredClone(r);
    const result=practiceCast(r,skill.skillType,'leader',1000);
    const check=outcomes[skill.effect.kind];
    if(check){
      assert.deepEqual(result,{});
      assert.ok(check(r),skill.skillName);
      assert.equal(r[skill.skillType+'Count'],1);
      const after=structuredClone(r);
      assert.equal(typeof practiceCast(r,skill.skillType,'leader',1001),'string');
      assert.deepEqual(r,after);
      enabled++;
    }else{
      assert.equal(result,'待后端接入');
      assert.deepEqual(r,before);
      locked++;
    }
  }
  assert.deepEqual([enabled,locked],[6,10]);
});

test('免费步、连击、被动与支援只更新本机记录，超步仍可配对',()=>{
  const r=runFor('anon');
  practiceCast(r,'active',{},1000);
  practiceMatch(r,6,false,1100);
  assert.equal(r.free,1);
  practiceMatch(r,6,true,1200);
  assert.equal(r.steps,25);
  assert.equal(r.free,0);
  assert.equal(r.energy,57);
  assert.equal(r.assist,1);
  practiceMatch(r,6,true,2000);
  assert.equal(r.passive,2);
  assert.equal(r.energy,81);
  assert.doesNotMatch(r.note,/分|Mock|练习/);
  r.steps=0;
  practiceMatch(r,6,true,3000);
  assert.equal(r.steps,-1);
  assert.equal(r.manual,3);
  assert.equal('practicePoints' in r,false);
  assert.equal('score' in r,false);
  assert.doesNotMatch(r.note,/分|Mock|练习/);
});
