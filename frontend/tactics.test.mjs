// 从仓库根目录运行 node --test frontend/tactics.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { initBattle, tacticalPlay, expire } from './mock-tactics.js?v=storyOnly';
import { predict, route } from './mock-board.js';
import { roster } from './characters.js?v=storyOnly';

const now=100000;
function game(...ids) {
  const board=['123421','563412','341145','562212','315635','415634'].map(line=>[...line].map(Number));
  const tactics=initBattle({ids},6);
  tactics.energy=60;
  tactics.ultimate=60;
  return {deadline:now+180000,state:{status:'playing',score:0,board,tactics}};
}
function cast(db,type='active',target,time=now) {
  const before=db.state.board.flat().sort();
  assert.deepEqual(tacticalPlay(db,'skill',{type,target},time),{});
  assert.deepEqual(db.state.board.flat().sort(),before);
  assert.equal(predict(db.state.board,1).length,1);
}
function match(db,time=now) {
  const path=predict(db.state.board,1)[0];
  const result=tacticalPlay(db,'match',{p1:path[0],p2:path.at(-1)},time);
  assert.ok(result.matched);
}
const miss=db=>tacticalPlay(db,'match',{p1:{row:0,col:0},p2:{row:0,col:1}},now);
test('八名角色、独立技能 ID',()=>{
  assert.deepEqual(roster.map(c=>c.id),['anon','tomori','taki','soyo','rana','taffy','sakiko','anon_doll']);
  assert.equal(new Set(roster.flatMap(c=>[c.activeSkill,c.passiveSkill,c.assistSkill,c.ultimateSkill].map(s=>s.skillId))).size,32);
});
test('爱音 · 免费和失误分离，定格加分，不可叠加',()=>{
  const db=game('anon','soyo','tomori');
  cast(db);
  assert.equal(typeof tacticalPlay(db,'skill',{type:'ultimate'},now),'string');
  miss(db);
  match(db);
  assert.equal(db.state.score,130);
  cast(db,'ultimate');
  match(db);match(db);match(db);
  assert.equal(db.state.tactics.steps,24);
  assert.equal(db.state.score,490);
});
test('灯 · 8 秒间隔仍连击，双星与共鸣，过期复原',()=>{
  const db=game('tomori','taki','anon'),t=db.state.tactics;
  cast(db);cast(db,'ultimate');
  match(db);match(db,now+8000);
  assert.equal(db.state.score,300);
  assert.equal(t.energy,63);
  match(db,now+26000);
  assert.equal(db.state.score,400);
});
test('立希 · 合奏增强预测，手动跟随并更新',()=>{
  const db=game('taki','tomori','soyo');
  cast(db);
  assert.equal(db.state.tactics.forecast.length,2);
  cast(db,'ultimate');
  assert.equal(db.state.tactics.forecast.length,4);
  match(db);
  assert.equal(db.state.tactics.forecast.length,3);
  assert.equal(db.state.score,100);
});
test('素世 · 移动与区内重排，范围外不变',()=>{
  const db=game('soyo','rana','taffy');
  cast(db,'active',{axis:'row',index:0});
  assert.deepEqual(db.state.board[0],[1,1,2,3,4,2]);
  const before=structuredClone(db.state.board);
  cast(db,'ultimate',{top:0,left:0,bottom:2,right:2});
  assert.notDeepEqual(db.state.board,before);
  db.state.board.forEach((line,r)=>line.forEach((v,c)=>{
    if(r>2||c>2)assert.equal(v,before[r][c]);
  }));
});
test('乐奈与塔菲 · 固定随机数验证奇遇概率和领域上限',t=>{
  t.mock.method(Math,'random',()=>.4);
  const db=game('rana','taffy','soyo');
  cast(db);cast(db,'ultimate');
  assert.equal(db.state.tactics.steps,30);
  const plain=game('rana','anon','soyo');
  cast(plain);
  assert.equal(plain.state.tactics.steps,26);
  const field=game('taffy','rana','soyo');
  cast(field);cast(field,'ultimate');
  assert.equal(field.state.tactics.shields,1);
  tacticalPlay(field,'pulse',{},now+12000);
  assert.equal(field.state.tactics.steps,29);
  assert.equal(field.state.tactics.pulses,0);
  assert.equal(typeof tacticalPlay(field,'pulse',{},now+15000),'string');
});
test('丰川祥子 · 充能扣费、冷却、次数和团队增益',()=>{
  const db=game('sakiko','tomori','taki'),t=db.state.tactics;
  cast(db,'active','leader');
  assert.equal(t.energy,72);
  assert.equal(typeof tacticalPlay(db,'skill',{type:'active',target:'leader'},now),'string');
  cast(db,'active','support',now+13000);
  assert.equal(t.support,30);
  cast(db,'ultimate',null,now+14000);
  match(db,now+15000);
  assert.equal(t.ultimate,27);
  assert.equal(t.support,20);
  assert.equal(typeof tacticalPlay(db,'skill',{type:'active',target:'leader'},now+26000),'string');
});
test('玩偶 · 替身、守护与紧急保护逐次耗尽',()=>{
  const db=game('anon_doll','anon','taki'),t=db.state.tactics;
  miss(db);cast(db);miss(db);
  assert.equal(t.steps,26);
  miss(db);assert.equal(t.steps,25);
  cast(db,'ultimate');
  expire(db,db.deadline);
  assert.equal(t.steps,28);
  assert.equal(db.state.status,'playing');
  expire(db,db.deadline);
  assert.equal(db.state.status,'lost');
});
test('连线仅允许同图，外围最多两折',()=>{
  const b=game('anon','soyo','taki').state.board;
  const a={row:0,col:0};
  assert.equal(route(b,a,{row:0,col:1}),null);
  assert.equal(route(b,a,{row:0,col:5}).length,4);
});
