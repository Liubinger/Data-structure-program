import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,statSync } from 'node:fs';
import { rhythm,advanceShuffle,deal,report,rules } from './challenge.js';
import { routes,finales,finaleFor } from './routes.js';
import { roster } from './characters.js';
import { predict } from './mock-board.js';

function game(id){
  return {...deal('hard'),status:'playing',nextShuffle:2000,revision:1,interval:2,
    tactics:{ids:[id],note:'',forecast:[]},remaining_seconds:225,hints_left:3,shuffles_left:2};
}
test('困难 · 225 秒 60 步，每 2 秒重排',()=>{
  const {steps,seconds,interval}=rules('hard');
  assert.deepEqual([steps,seconds,interval],[60,225,2]);
});
test('五连奖励只发一次，失误清空连击，记录最好成绩',()=>{
  const s=game('anon');
  for(let i=0;i<10;i++){
    s.tactics.combo=i>0;
    rhythm(s,'match',{},{matched:true},500);
    assert.equal(s.nextShuffle,2000+Math.floor((i+1)/5)*3000);
  }
  rhythm(s,'match',{},{matched:false},580);
  assert.equal(s.tactics.chain,0);
  assert.equal(s.tactics.bestChain,10);
  assert.equal(s.tactics.misses,1);
  assert.equal(s.freezes,2);
});
test('立希、祥子延迟效果有上限，关闭重排时不生效',()=>{
  for(const [id,a,b] of [['taki',2,5],['sakiko',3,6]]){
    for(const type of ['active','ultimate']){
      const s=game(id);
      const cast=()=>rhythm(s,'skill',{type},{},100);
      cast();
      assert.equal(s.nextShuffle,2000+(type==='active'?a:b)*1000);
      for(let i=0;i<8;i++)cast();
      assert.equal(s.nextShuffle,11000);
      s.nextShuffle=0;
      cast();
      assert.equal(s.nextShuffle,0);
    }
  }
});
test('素世保护仅一轮，行、列和选区均可与单格保护共存',()=>{
  for(const target of [{axis:'row',index:3},{axis:'col',index:4},{top:2,left:3,bottom:5,right:6}]){
    const s=game('soyo'),before=s.board;
    rhythm(s,'skill',{type:target.axis?'active':'ultimate',target},{},500);
    assert.equal(advanceShuffle(s,1999),false);
    assert.ok(s.lock);
    assert.equal(advanceShuffle(s,2000,{row:0,col:0}),true);
    assert.equal(s.lock,undefined);
    assert.equal(s.board[0][0],before[0][0]);
    before.forEach((row,r)=>row.forEach((v,c)=>{
      if(target.axis==='row'?r===3:target.axis==='col'?c===4:r>=2&&r<=5&&c>=3&&c<=6)
        assert.equal(s.board[r][c],v);
    }));
    assert.deepEqual(s.board.flat().sort(),before.flat().sort());
    assert.ok(predict(s.board,1).length);
  }
});
test('结算 · 五级评价与失败分开，不影响分数',()=>{
  const s=game('anon');
  assert.equal(report(s).rank,'—');
  s.status='won';
  s.tactics.bestChain=5;
  assert.equal(report(s).rank,'SSS');
  s.tactics.misses=1;
  assert.equal(report(s).rank,'SS');
  s.hints_left=2;
  assert.equal(report(s).rank,'S');
  s.remaining_seconds=100;
  assert.equal(report(s).rank,'A');
  s.remaining_seconds=10;
  assert.equal(report(s).rank,'B');
});
test('六章 64 种选择均可结算，隐藏结局只有一种走法',()=>{
  const counts=[0,0,0];
  for(let i=0;i<64;i++)counts[finaleFor([...i.toString(2).padStart(6,'0')].map(Number))]++;
  assert.deepEqual(counts,[22,41,1]);
  assert.equal(finaleFor([0,1,0,1,0,1]),2);
});
test('八条个人线与三封来信共 35 条语音，索引及文件可用',()=>{
  const voices=JSON.parse(readFileSync(new URL('./audio/voices/manifest.json',import.meta.url)));
  const files=new Set();
  function check(id,line){
    const [path]=voices[id]['line:'+line];
    assert.ok(statSync(new URL('./audio/voices/'+path,import.meta.url)).size>100);
    files.add(path);
  }
  assert.equal(roster.length,8);
  for(const c of roster)for(const i of [1,3,5,6])check(c.id,routes[c.id][i]);
  for(const [,id,text] of finales)check(id,text);
  assert.equal(files.size,35);
});
