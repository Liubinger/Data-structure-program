// 固定教学样例。实战仅展开已返回的折点，绝不搜索玩家棋盘。
import { tiles } from './chapters.js?v=encore21';
import { repair, predict } from './mock-board.js';
const rate=document.querySelector('#rate'), symbols=document.querySelector('#symbols');
let pictures=false;
const dialog = document.querySelector('#lab');
const matrix = document.querySelector('#matrix');
const trace = document.querySelector('#trace');
const tabs = [...dialog.querySelectorAll('nav button')];
const [reset,prev,next,play] = dialog.querySelectorAll('footer button');
let last, timer, frames, step;
export function resetRoute() { last = null; }
export function recordRoute(board,path,reshuffled) {
  last = { board: board.map(row=>row.slice()), path, reshuffled };
}
function sample(index) {
  const board = ['120031','040202','324035','500004','204203','332245'].map(r=>Array.from(r,Number));
  const bfs=index===7;
  const end = index>=6?[3,4]:[[0,3],[3,3],[0,5]][index];
  if(index>=6){
    board[1][2]=board[2][2]=board[3][2]=board[3][3]=0;
    board[0][3]=board[1][1]=board[2][0]=2;
  }
  if (index === 1) board[1][3] = 0;
  board[0][1] = index === 2 ? 2 : 0;
  board[0][5] = 3;
  board[end[0]][end[1]] = 1;
  const queue = [{ row:0,col:0,dir:-1,turns:0,path:[] }];
  const visited = new Map();
  const steps = [];
  const start = performance.now();
  // 方向也是状态的一部分。按转折数分层，优先扩展转折最少的队头。
  let peak=0;
  while (queue.length) {
    peak=Math.max(peak,queue.length);
    if(!bfs)queue.sort((a,b)=>a.turns-b.turns);
    const p = queue.shift();
    const path = [...p.path,[p.row,p.col]];
    const done = p.row===end[0] && p.col===end[1];
    const head = queue.slice(0,3).map(q=>'('+q.row+','+q.col+')').join(' ');
    const seen=[...new Set([...visited.keys()].map(k=>k.split(',').slice(0,2).join()))];
    const sample={seen,bfs,peak,count:visited.size,queue:queue.map(q=>'('+q.row+','+q.col+')')};
    steps.push({...sample,board,path,turns:p.turns,
      stats:'已发现 '+visited.size+' 个方向状态 · 队列剩余 '+queue.length+' '+head});
    if(done){
      for(let i=path.length-2;i>=0;i--){
        steps.push({...sample,board,path:path.slice(i).reverse(),turns:p.turns,code:2,stats:'回溯前驱 · ('+path[i].join(',')+')'});
      }
      break;
    }
    [[0,1],[1,0],[0,-1],[-1,0]].forEach(([dy,dx],dir)=>{
      const row=p.row+dy, col=p.col+dx;
      const turns=p.turns+Number(p.dir!==-1 && dir!==p.dir);
      const key=[row,col,dir].join();
      if (turns>2 || row< -1 || col< -1 || row>6 || col>6 || visited.get(key)<=turns) return;
      if (board[row]?.[col] && (row!==end[0] || col!==end[1])) return;
      visited.set(key,turns);
      queue.push({row,col,turns,dir,path});
      const frame=steps.at(-1);
      frame.enqueue=(frame.enqueue||'')+' ('+row+','+col+')';
    });
  }
  const ms = performance.now()-start;
  for(const frame of steps)frame.ms=ms;
  steps.at(-1).stats += (bfs?'　最少格数 · ':'　最少转折 · ')+(ms<0.01?'<0.01':ms.toFixed(2))+' ms';
  return steps;
}
function replay({board,path,reshuffled}) {
  const points=[[path[0].row,path[0].col]];
  const steps=[{board,path:points.slice(),turns:0,stats:'接口路径 · 起点'}];
  for (let i=1;i<path.length;i++) {
    const a=path[i-1], b=path[i];
    const dy=b.row-a.row, dx=b.col-a.col;
    for(let j=1;j<=Math.abs(dy)+Math.abs(dx);j++) {
      points.push([a.row+j*Math.sign(dy),a.col+j*Math.sign(dx)]);
      steps.push({board,path:points.slice(),turns:i-1,stats:'接口路径 · '+(reshuffled?'消除后自动重排':'未重排')});
    }
  }
  return steps;
}
function deadlock(){
  const before=[[1,2,3,4],[3,4,1,2],[2,1,4,3],[4,3,2,1]];
  const state={board:before.map(row=>row.slice())};
  repair(state);
  const [path]=predict(state.board,1);
  return [{board:before,path:[],turns:0,code:3,stats:'没有合法配对 · 头像数量均为偶数'},
    {board:state.board,path:path.map(p=>[p.row,p.col]),turns:path.length-2,code:4,stats:'交换两格后重新检查 · 数量不变'}];
}
function sorting(){
  const rows=[['夏',800,46],['秋',900,58],['春',900,38],['冬',700,40]];
  const result=[];
  const copy=rows.slice();
  const after=(a,b)=>a[1]<b[1] || (a[1]===b[1] && a[2]>b[2]);
  let insertion=0,writes=0,comparisons=0,swaps=0;
  for(let i=1;i<copy.length;i++){
    const item=copy[i];let j=i;
    while(j>0){
      insertion++;
      if(!after(copy[j-1],item))break;
      copy[j]=copy[j-1];writes++;j--;
    }
    if(j!==i){copy[j]=item;writes++;}
  }
  function capture(i,stats){
    result.push({rows:rows.map(row=>row.slice()),i,stats,code:5});
  }
  for(let n=rows.length;n>1;n--)for(let i=0;i<n-1;i++){
    const a=rows[i],b=rows[i+1];
    capture(i,'比较相邻成绩');
    comparisons++;
    if(after(a,b)){
      swaps++;
      [rows[i],rows[i+1]]=[b,a];capture(i,'交换顺序');
    }
  }
  capture(-2,'完成 · 同分时用时短者优先');
  for(const f of result)f.summary='同一组成绩 · 冒泡 '+comparisons+' 次比较 / '+swaps*2+' 次写入　插入 '+insertion+' 次比较 / '+writes+' 次写入';
  return result;
}
function stop() {
  clearInterval(timer);
  timer=null;
  play.textContent='播放';
}
function nodeQueue(items){
  const line=document.createElement('div');
  line.textContent='队首 → '+(items.join(' → ')||'空');
  return line;
}
function draw() {
  const {board,path,stats,turns}=frames[step];
  const f=frames[step];
  const metric=document.querySelector('#metric');
  metric.textContent=f.summary||'';
  if(f.seen){
    metric.textContent=(f.bfs?'BFS · 先进先出':'转折优先')+'　'+f.count+' 个方向状态 · 峰值队列 '+f.peak+
      ' · 样例总耗时 '+f.ms.toFixed(3)+' ms（含记录）';
    metric.append(document.createElement('br'),'队列载荷估算 '+f.peak*16+' B（每项 4 个 int32，不含路径和对象）');
    metric.append(nodeQueue(f.queue));
  }
  symbols.hidden=!!f.rows;
  matrix.classList.toggle('sortDemo',!!f.rows);
  const pseudo=document.querySelector('#pseudo');
  pseudo.replaceChildren();
  const lines=f.rows?['比较分数与用时','逆序时交换相邻记录']:f.code>=3?['枚举同类配对','修复死局并验证']:last && tabs[3].getAttribute('aria-pressed')==='true'?['依次展开接口返回的路径']:[f.bfs?'先进先出取队头':'取最少转折的队头','扩展四邻并入队','回溯前驱'];
  const sample=document.querySelector('#sample');
  sample.textContent='C 教学片段 · 非引擎源码';
  const code=f.rows?['if (a.score < b.score || (a.score == b.score && a.time > b.time))','    swap(&rows[i], &rows[i+1]);']:
    f.code>=3?['if (!find_pair(board))','    repair_and_check(board);']:
    lines.length===1?['draw_point(path[i]);']:
    [f.bfs?'Node *p = dequeue(&queue);':'Node *p = pop_min_turns(&queue);','if (turns <= 2 && improves(q)) push(&queue, q);','for (; p != NULL; p = p->prev) mark(p);'];
  lines.forEach((line,i)=>{
    const tag=document.createElement('span');tag.textContent=line;
    tag.classList.toggle('hot',i===(f.rows?Number(stats==='交换顺序'):f.code>=3?f.code-3:f.code??Number(!!f.enqueue)));
    pseudo.append(tag);
    const snippet=document.createElement('code');
    snippet.textContent=code[i];
    snippet.classList.toggle('hot',tag.classList.contains('hot'));
    sample.append(snippet);
  });
  if(f.rows){
    matrix.replaceChildren();
    f.rows.forEach(([name,score,seconds],i)=>{
      const row=document.createElement('p');
      row.textContent=(i+1)+'　'+name+'　'+score+' 分 · '+seconds+' 秒';
      if(i===f.i||i===f.i+1)row.className='route';
      matrix.append(row);
    });
  }else{
  matrix.style.gridTemplateColumns='repeat('+(board.length+2)+',1fr)';
  matrix.replaceChildren();
  for(let y=-1;y<=board.length;y++) for(let x=-1;x<=board.length;x++) {
    const cell=document.createElement('span');
    cell.textContent=board[y]?.[x] ?? '·';
    if(pictures && board[y]?.[x]){
      const img=new Image();img.src=tiles[(board[y][x]-1)%8].src;img.alt=cell.textContent;cell.replaceChildren(img);
    }
    cell.classList.toggle('empty',!board[y]?.[x]);
    cell.classList.toggle('route',path.some(([r,c])=>r===y && c===x));
    if(f.seen?.includes(y+','+x))cell.classList.add('seen');
    cell.classList.toggle('head',path.at(-1)?.join() === [y,x].join());
    matrix.append(cell);
  }
  }
  play.disabled=frames.length===1;
  trace.textContent=(step+1)+' / '+frames.length+(f.rows?'　':'　转折 '+turns+' 次　')+stats+(f.enqueue?'　入队'+f.enqueue:'');
  prev.disabled=!step;
  next.disabled=step===frames.length-1;
  if(next.disabled){
    stop();
    if(presenting)slideTimer=setTimeout(presentNext,1250);
  }
}
let presenting=false,slideTimer,slideIndex;
const defense=document.querySelector('#defense');
function endPresentation(){
  presenting=false;
  clearTimeout(slideTimer);
  defense.textContent='一键答辩演示';
  stop();
}
function presentNext(){
  const i=[0,1,6,2,7,4,5][slideIndex++];
  if(i===undefined)return endPresentation();
  tabs[i].click();
  if(frames.length>1)play.click();
}
defense.onclick=()=>{
  if(presenting)return endPresentation();
  presenting=true;slideIndex=0;
  defense.textContent='停止演示';
  presentNext();
};
dialog.addEventListener('click',e=>{
  if(e.isTrusted && presenting && e.target.closest('nav,footer'))endPresentation();
},true);
tabs.forEach((tab,i)=>tab.onclick=()=>{
  stop();
  tabs.forEach(b=>b.setAttribute('aria-pressed',b===tab));
  frames=i===5?sorting():i===4?deadlock():i===3?replay(last):sample(i);
  step=0;
  draw();
});
reset.onclick=()=>{stop();step=0;draw();};
prev.onclick=()=>{stop();step--;draw();};
next.onclick=()=>{stop();step++;draw();};
play.onclick=()=>{
  if(timer) return stop();
  if(next.disabled) {step=0;draw();}
  if(next.disabled) return;
  play.textContent='暂停';
  timer=setInterval(()=>{step++;draw();},Number(rate.value));
};
for(const b of document.querySelectorAll('.labOpen')) b.onclick=()=>{
  tabs[3].disabled=!last;
  tabs[last?3:0].click();
  dialog.showModal();
};
dialog.querySelector('.close').onclick=()=>dialog.close();
rate.onchange=()=>{if(timer){stop();play.click();}};
symbols.onclick=()=>{pictures=!pictures;symbols.textContent=pictures?'切换数字':'切换头像';draw();};
dialog.onclose=endPresentation;
