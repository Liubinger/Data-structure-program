import test from 'node:test';
import assert from 'node:assert/strict';
import { predict } from './mock-board.js';

function storage() {
  const values=new Map();
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
globalThis.sessionStorage=storage();
globalThis.localStorage=storage();
globalThis.location={search:'?mock=1',origin:'http://localhost'};

test('剧情演示只使用 Mock，覆盖开局、技能、冲突与独立排行',async t=>{
  const original=globalThis.fetch;
  let requests=0;
  globalThis.fetch=()=>{ requests++; throw Error('unexpected HTTP'); };
  t.after(()=>{globalThis.fetch=original;});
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
  await api.logout();
  assert.equal(requests,0);
});
