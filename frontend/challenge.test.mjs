import test from 'node:test';
import assert from 'node:assert/strict';
import { deal, rules, advanceShuffle,stars } from './challenge.js';
import { predict,repair } from './mock-board.js';

for(const [difficulty,size,interval] of [['easy',6,5],['normal',8,3],['hard',10,2]]){
  test(difficulty+' · 定时重排保留空格和计数，不消耗道具，清除旧预测',()=>{
    const {board,challenge}=deal(difficulty);
    assert.equal(board.length,size);
    assert.equal(challenge.interval,interval);
    const [first]=predict(board,1);
    for(const p of [first[0],first.at(-1)])board[p.row][p.col]=0;
    const s={board,status:'playing',interval,nextShuffle:1000,revision:7,shuffles_left:2,tactics:{forecast:[first]}};
    repair(s);
    assert.equal(advanceShuffle(s,999),false);
    for(let n=0;n<12;n++){
      const before=s.board;
      const due=s.nextShuffle;
      assert.equal(advanceShuffle(s,due),true);
      assert.equal(s.nextShuffle,due+interval*1000);
      assert.equal(s.revision,8+n);
      assert.notDeepEqual(s.board,before);
      assert.deepEqual(s.board.flat().sort(),before.flat().sort());
      assert.deepEqual(s.board.flat().map(Boolean),before.flat().map(Boolean));
      assert.equal(s.shuffles_left,2);
      assert.deepEqual(s.tactics.forecast,[]);
      assert.ok(predict(s.board,1).length);
    }
    const t=s.nextShuffle;
    advanceShuffle(s,t+interval*1000*12+1);
    assert.equal(s.nextShuffle,t+interval*1000*13);
    s.status='won';
    assert.equal(advanceShuffle(s,s.nextShuffle),false);
  });
}
test('每日初始局面一致，跨日期变化，无尽轮次递增，自定义可关闭定时重排',()=>{
  const daily=day=>deal('easy',{kind:'daily'},'anon',day).board;
  assert.deepEqual(daily('2026-01-01'),daily('2026-01-01'));
  assert.notDeepEqual(daily('2026-01-01'),daily('2026-01-02'));
  assert.equal(rules('easy',{kind:'endless',round:6}).size,10);
  const c=deal('normal',{kind:'custom',size:4,pool:['anon','tomori'],interval:0});
  assert.equal(c.challenge.interval,0);
  assert.equal(new Set(c.board.flat()).size,2);
  assert.equal(c.board.length,4);
  assert.ok(deal('easy',{kind:'solo'},'sakiko').board.flat().includes(7));
});
test('星级、最后一对与终局保护',()=>{
  const s={status:'playing',board:[[1,1],[0,0]],nextShuffle:1,interval:2};
  assert.equal(advanceShuffle(s,1),false);
  assert.equal(s.nextShuffle,0);
  assert.equal(stars(s),0);
  assert.equal(stars({...s,status:'won',remaining_seconds:80,challenge:{seconds:180},
    hints_left:3,shuffles_left:2,tactics:{steps:5}}),3);
});
