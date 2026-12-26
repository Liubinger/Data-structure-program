import test from 'node:test';
import assert from 'node:assert/strict';
import {deal,advanceShuffle,rhythm,report} from './challenge.js';
import {initBattle,tacticalPlay} from './mock-tactics.js';
import {obstacles} from './obstacles.js';
import {predict,route,move,drawRandom} from './mock-board.js';

function setup(kind='story',chapter=0,level='easy'){
  const s={...deal(level,{kind}),score:0,status:'playing',revision:0,chapter,hints_left:3,shuffles_left:2};
  s.tactics=initBattle({ids:['soyo','anon_doll','taki'],upgraded:false},s.board.length);
  s.tactics.steps=s.challenge.steps;
  s.interval=s.challenge.interval;
  s.nextShuffle=s.interval*1000;
  const db={state:s,deadline:500000};
  obstacles(s,'start');
  return db;
}
function match(db,time){
  const s=db.state;
  const [path]=predict(s.board,1,s.ice);
  assert.ok(path,'未冻结的可消除路径');
  const params={p1:path[0],p2:path.at(-1)};
  const response=tacticalPlay(db,'match',params,time);
  assert.equal(response.matched,true);
  rhythm(s,'match',params,response,time);
  obstacles(s,'match');
}
test('完美配对边界、能量上限、十连加分与结束时间',()=>{
  const db=setup(),s=db.state;
  match(db,100);
  assert.equal(s.tactics.energy,25); // 基础 10 + 立希首次支援 15
  const baseline=s.tactics.energy;
  match(db,1100);
  assert.equal(s.tactics.perfect,true);
  assert.equal(s.tactics.energy-baseline,19); // 基础 10 + 连击 4 + 完美 5
  match(db,2101);
  assert.equal(s.tactics.perfect,false);
  for(let i=4;i<=10;i++)match(db,i*1000);
  assert.equal(s.tactics.feverUntil,16000);
  assert.equal(s.score,1000);
  assert.equal(s.tactics.energy,100);
  match(db,12000);
  assert.equal(s.score,1150);
  match(db,16000);
  assert.equal(s.score,1250);
});
test('道具提示固定一轮，路径仍可用，不重复消耗',()=>{
  const db=setup(),s=db.state;
  const {pair}=tacticalPlay(db,'hint',{},100);
  const before=s.board;
  assert.ok(advanceShuffle(s,5000));
  for(const p of pair)assert.equal(s.board[p.row][p.col],before[p.row][p.col]);
  assert.ok(route(s.board,...pair));
  assert.equal(s.hints_left,2);
  assert.equal(s.hintLock,undefined);
  assert.equal(s.tactics.forecast.length,1);
  advanceShuffle(s,10000);
  assert.equal(s.tactics.forecast.length,0);
});
test('训练关无重排，启用不限步时不扣步',()=>{
  const db=setup('training'),s=db.state;
  s.cheats={time:true,steps:true};
  assert.equal(s.interval,0);
  const steps=s.tactics.steps;
  match(db,1000);
  assert.equal(s.tactics.steps,steps);
});
test('冰晶禁止直接点选，邻格消除解冻，死局自动解冻',()=>{
  const db=setup('ice'),s=db.state;
  s.board=[[1,1],[2,2]];s.ice=[2];
  const bad=tacticalPlay(db,'match',{p1:{row:1,col:0},p2:{row:1,col:1}},1000);
  assert.equal(typeof bad,'string');
  assert.equal(s.score,0);
  match(db,2000);
  assert.deepEqual(s.ice,[]);
  s.ice=[2,3];obstacles(s,'auto');
  assert.ok(predict(s.board,1,s.ice).length);
});
for(const kind of ['ice','mist','boss'])test(kind+' · 每轮洗牌后仍可完成六章挑战',()=>{
  for(let chapter=0;chapter<6;chapter++){
    const db=setup(kind,chapter,['easy','normal','hard'][chapter%3]),s=db.state;
    if(kind!=='ice')assert.ok(s.mist.length);
    if(kind!=='mist')assert.ok(s.ice.length);
    for(let i=1;i<=s.challenge.pairs;i++){
      if(advanceShuffle(s,s.nextShuffle))obstacles(s,'auto');
      match(db,i*5100);
    }
    assert.equal(s.status,'won');
    assert.equal(s.board.flat().some(Boolean),false);
  }
});

test('每日挑战 · 同一日期相同操作，刷新前后的自动重排、手动重排和随机技能均一致',()=>{
  function daily(){
    return {...deal('normal',{kind:'daily'},'anon','2026-12-27'),status:'playing',interval:3,nextShuffle:3000,revision:0};
  }
  const a=daily();
  let b=daily();
  for(let i=1;i<=12;i++){
    b=JSON.parse(JSON.stringify(b));
    for(const game of [a,b]){
      if(i===3)move(game,'shuffle');
      if(i===5)move(game,'jam');
      assert.equal(advanceShuffle(game,i*3000,{row:1,col:2}),true);
    }
    assert.deepEqual(a.board,b.board);
    assert.equal(drawRandom(a,'reward'),drawRandom(b,'reward'));
  }
  const c=daily(),d=daily();
  drawRandom(c,'skill');
  drawRandom(c,'reward');
  assert.equal(drawRandom(c,'auto'),drawRandom(d,'auto'));
});
test('评级明细与 SS / SSS 门槛一致，手动道具单独计入',()=>{
  const s=setup().state;
  s.status='won';
  s.remaining_seconds=99;
  s.tactics.bestChain=5;
  assert.equal(report(s).rank,'SSS');
  s.hints_left--;
  assert.equal(report(s).rank,'SS');
  assert.deepEqual(report(s).criteria,{time30:true,time55:true,noProps:false,clean:true,chain:true});
});
