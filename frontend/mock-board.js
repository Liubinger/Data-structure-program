// 仅供本地战术 Mock 使用。位置变化后不能再使用初始样例的固定配对表。
const equal = (a,b) => a.row === b.row && a.col === b.col;
const distance = (a,b) => Math.abs(a.row-b.row) + Math.abs(a.col-b.col);
const cell = (b,p) => b[p.row]?.[p.col];
const occupied = b => b.flatMap((line,row) => line.flatMap((id,col) => id ? [{row,col}] : []));

function clear(b,a,z) {
  const dy = Math.sign(z.row-a.row), dx = Math.sign(z.col-a.col);
  for (let i=1; i<distance(a,z); i++) if (b[a.row+i*dy]?.[a.col+i*dx]) return false;
  return true;
}

// 在直线、L 形、横折和竖折模板中验证空格（含一圈外围）。
export function route(b,a,z) {
  if (!cell(b,a) || cell(b,a)!==cell(b,z) || equal(a,z)) return null;
  if ((a.row===z.row || a.col===z.col) && clear(b,a,z)) return [a,z];
  for (const p of [{row:a.row,col:z.col},{row:z.row,col:a.col}]) {
    if (!cell(b,p) && clear(b,a,p) && clear(b,p,z)) return [a,p,z];
  }
  let best = null;
  for (const axis of ['row','col']) {
    for (let i=-1; i<=b.length; i++) {
      const p={...a,[axis]:i}, q={...z,[axis]:i};
      if (equal(p,q) || cell(b,p) || cell(b,q)) continue;
      if (clear(b,a,p) && clear(b,p,q) && clear(b,q,z)) {
        const path=[a,p,q,z];
        if (!best || length(path)<length(best)) best=path;
      }
    }
  }
  return best;
}
const length = path => path.slice(1).reduce((sum,p,i) => sum+distance(path[i],p),0);
function bestPair(b,ice=[]) {
  const list=occupied(b).filter(p=>!ice.includes(p.row*b.length+p.col));
  let best=null;
  for (let i=0;i<list.length;i++) for (let j=i+1;j<list.length;j++) {
    const path=route(b,list[i],list[j]);
    if (!path) continue;
    if (path.length===2 && length(path)===1) return path;
    if (!best || path.length<best.length || (path.length===best.length && length(path)<length(best))) best=path;
  }
  return best;
}
export function predict(board,count,ice=[]) {
  const b=board.map(line=>line.slice()), result=[];
  while (result.length<count) {
    const path=bestPair(b,ice);
    if (!path) break;
    result.push(path);
    for (const {row,col} of [path[0],path.at(-1)]) b[row][col]=0;
  }
  return result;
}
function swap(b,a,z) {
  [b[a.row][a.col],b[z.row][z.col]]=[cell(b,z),cell(b,a)];
}
// 每日挑战把各类随机序列的游标随快照保存。技能不会消耗定时重排的随机数。
export function drawRandom(state,stream) {
  const c=state.challenge;
  if(c?.kind!=='daily')return Math.random();
  const cursors=c.cursors??={};
  const salt={deal:0,auto:1171,shuffle:2371,skill:3571,reward:4771}[stream];
  const seed=cursors[stream]??(Number(c.day.replaceAll('-',''))+salt);
  cursors[stream]=(Math.imul(seed,1664525)+1013904223)>>>0;
  return cursors[stream]/4294967296;
}

// 在副本上尝试，拒绝无变化、死局或越界操作；不会改动范围外格子。
export function move(state,kind,target={}) {
  const original=state.board, n=original.length;
  const stream=kind==='shuffle'?(target.fixed?'auto':'shuffle'):'skill';
  const pick=list=>list[Math.floor(drawRandom(state,stream)*list.length)];
  const valid=x=>Number.isInteger(x) && x>=0 && x<n;
  const {axis,index,top,left,bottom,right}=target;
  if (kind==='rotate' && (!['row','col'].includes(axis) || !valid(index))) return false;
  if (kind==='region' && ![top,left,bottom,right].every(valid)) return false;
  const list=occupied(original).filter(p=>kind!=='shuffle' || !target.fixed?.has(p.row*n+p.col))
    .filter(p=>kind!=='region' ||
    (p.row>=top && p.row<=bottom && p.col>=left && p.col<=right));
  for(let attempt=0;attempt<24;attempt++) {
    const b=original.map(line=>line.slice());
    if (kind==='rotate') {
      for(let i=0;i<n;i++) {
        if(axis==='row') b[index][(i+1)%n]=original[index][i];
        else b[(i+1)%n][index]=original[i][index];
      }
    } else if (['region','shuffle'].includes(kind)) {
      for(let i=list.length-1;i>0;i--) swap(b,list[i],list[Math.floor(drawRandom(state,stream)*(i+1))]);
    } else {
      let pool=[...list];
      const limit=kind==='field'?1:kind==='laugh'?2:3;
      for(let i=0;i<limit && pool.length>1;i++) {
        const a=pick(pool), z=pick(pool.filter(p=>cell(b,p)!==cell(b,a)));
        if(!z) break;
        swap(b,a,z);
        pool=pool.filter(p=>p!==a && p!==z);
      }
    }
    if (b.some((line,r)=>line.some((v,c)=>v!==original[r][c])) && bestPair(b)) {
      state.board=b;
      return true;
    }
    if (kind==='rotate') break;
  }
  return false;
}
export function repair(state) {
  const b=state.board, list=occupied(b);
  if (!list.length || bestPair(b)) return false;
  // 最上方两格可借外圈相连，位置不同行时取各列最上方的一格。
  const a=list[0], z=list.find(p=>p.col!==a.col) || list[1];
  swap(b,z,list.find(p=>p!==a && cell(b,p)===cell(b,a)));
  return true;
}
