// 仅在本地演示服务中生成棋盘，正式游戏由服务器返回完整状态。
import { repair, move } from './mock-board.js';
import { tiles } from './chapters.js?v=encore21';
export const kinds = {story:'剧情', daily:'每日挑战', endless:'无尽挑战', solo:'角色挑战', training:'自由训练',ice:'冰晶关',mist:'迷雾关',boss:'章节首领', custom:'自定义'};
export const dayKey = () => new Date().toISOString().slice(0,10);

export function rules(level,options={}) {
  const kind=Object.hasOwn(kinds,options.kind)?options.kind:'story';
  const round=kind==='endless'?Math.max(1,Math.trunc(options.round)||1):1;
  let size=level==='hard'?10:level==='normal'?8:6;
  if(kind==='daily') size=8;
  if(kind==='endless') size=round<3?6:round<6?8:10;
  if(kind==='custom' && [4,6,8,10].includes(options.size)) size=options.size;
  const pairs=size*size/2;
  const seconds=kind==='custom'?Math.max(30,Math.min(600,Number(options.seconds)||180)):
    kind==='daily'?160:kind==='endless'?Math.max(60,120+size*10-round*10):
    size===10?225:size===8?240:180;
  const steps=pairs+(kind==='daily'?6:kind==='solo'?4:size===10?10:size===8?12:8);
  const interval=kind==='training'?0:kind==='custom'?Math.min(20,Math.max(0,Math.trunc(options.interval)||0)):
    size===10?2:size===8?3:5;
  return {kind,round,size,seconds,steps,interval,pairs};
}

function seeded(key) {
  let seed=Number(key.replaceAll('-',''));
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
export function deal(level,options={},leader,day=dayKey()) {
  const config=rules(level,options);
  const {size,pairs,kind}=config;
  const random=kind==='daily'?seeded(day):Math.random;
  const ids=tiles.map(t=>t.id);
  let pool=ids.slice(0,Math.min(8,size));
  if(kind==='custom' && Array.isArray(options.pool)){
    const selected=ids.filter(id=>options.pool.includes(id));
    if(selected.length>=2) pool=selected;
  }
  if(kind==='solo') pool=[leader,...ids.filter(id=>id!==leader)].slice(0,Math.min(size,8));
  const values=[];
  for(let i=0;i<pairs;i++){
    const type=ids.indexOf(pool[i%pool.length])+1;
    values.push(type,type);
  }
  for(let i=values.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [values[i],values[j]]=[values[j],values[i]];
  }
  const state={board:Array.from({length:size},(_,i)=>values.slice(i*size,i*size+size))};
  repair(state);
  return {...state,challenge:{...config,day:kind==='daily'?day:null,pool}};
}
// 由 Mock 服务结算时间，不消耗道具。切回标签页只同步一帧，不连播积压动画。
export function protectedCell(lock,r,c){
  if(!lock)return false;
  if(lock.axis)return (lock.axis==='row'?r:c)===lock.index;
  return r>=lock.top&&r<=lock.bottom&&c>=lock.left&&c<=lock.right;
}
export function advanceShuffle(state,now,pin){
  const {nextShuffle,interval}=state;
  if(!interval || !nextShuffle || now<nextShuffle || state.status!=='playing')return false;
  const period=interval*1000;
  const cycles=1+Math.floor((now-nextShuffle)/period);
  state.nextShuffle+=cycles*period;
  const fixed=new Set();
  const hinted=state.hintLock;
  if(hinted){
    for(const p of hinted)fixed.add(p.row*state.board.length+p.col);
    delete state.hintLock;
  }
  const n=state.board.length;
  if(Number.isInteger(pin?.row)&&Number.isInteger(pin.col)&&state.board[pin.row]?.[pin.col])
    fixed.add(pin.row*n+pin.col);
  const lock=state.lock;
  if(lock){
    for(let r=0;r<n;r++)for(let c=0;c<n;c++){
      if(protectedCell(lock,r,c))fixed.add(r*n+c);
    }
    delete state.lock;
  }
  if(!move(state,'shuffle',{fixed})) {
    if(new Set(state.board.flat().filter(Boolean)).size<2) state.nextShuffle=0;
    return false;
  }
  if(state.tactics) state.tactics.forecast=hinted?[hinted]:[];
  state.shuffleCount=(state.shuffleCount||0)+1;
  state.revision++;
  return true;
}
export function stars(state){
  if(state.status!=='won') return 0;
  const fast=state.remaining_seconds>=state.challenge.seconds*.3;
  return 1+Number(fast && state.tactics.steps>=3)+Number(state.hints_left===3 && state.shuffles_left===2);
}

// 只处理已经被 Mock 判定成功的操作。连续奖励在每个五连击节点发一次。
export function rhythm(s,action,body,result,now=Date.now()){
  const t=s.tactics;
  if(action==='match'){
    t.chain=result.matched?(t.combo?(t.chain||0)+1:1):0;
    t.bestChain=Math.max(t.bestChain||0,t.chain);
    if(!result.matched)t.misses=(t.misses||0)+1;
  }
  if(s.status!=='playing')return;
  if(action==='match' && t.chain && t.chain%10===0 && s.challenge?.kind!=='training'){
    t.feverUntil=now+6000;
    t.note+=' · FEVER 6 秒';
  }
  if(!s.nextShuffle)return;
  let delay=0;
  if(action==='match' && t.chain && t.chain%5===0){
    delay=Math.max(3000,(t.feverUntil||0)-Math.max(now,s.freezeUntil||0));
  }
  if(action==='skill'){
    const ultimate=body.type==='ultimate';
    if(t.ids[0]==='taki') delay=ultimate?5000:2000;
    if(t.ids[0]==='sakiko') delay=ultimate?6000:3000;
    if(t.ids[0]==='soyo'){
      s.lock={...body.target};
      t.note+=' · 选区抵御下一次重排';
    }
  }
  if(delay){
    const remaining=Math.max(0,(s.freezeUntil||0)-now);
    const extra=Math.min(delay,Math.max(0,9000-remaining));
    if(!extra)return;
    s.freezeUntil=now+remaining+extra;
    s.nextShuffle=Math.max(now,s.nextShuffle)+extra;
    s.freezes=(s.freezes||0)+1;
    t.note+=' · 冻结 '+Number((extra/1000).toFixed(1))+' 秒';
  }
}
export function report(s){
  const t=s.tactics;
  const speed=s.remaining_seconds/s.challenge.seconds;
  const props=5-s.hints_left-s.shuffles_left;
  const quality=Number(speed>=.3)+Number(speed>=.55)+Number(!props)+Number(!t.misses)+Number(t.bestChain>=5);
  return {rank:s.status==='won'?['B','B','A','S','SS','SSS'][quality]:'—',
    best:t.bestChain||0,misses:t.misses||0,props,freezes:s.freezes||0};
}
