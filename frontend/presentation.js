import { roster } from './characters.js?v=encore21';

const root=document.documentElement;
const toggle=document.querySelector('#lite');
export const lite=()=>root.hasAttribute('data-lite')||matchMedia('(prefers-reduced-motion: reduce)').matches;
function quality(on){
  root.toggleAttribute('data-lite',on);
  toggle.setAttribute('aria-pressed',on);
  toggle.textContent='低性能模式 · '+(on?'开':'关');
}
quality(localStorage.getItem('link.lite')==='on');
toggle.onclick=()=>{
  const on=!root.hasAttribute('data-lite');
  quality(on);
  localStorage.setItem('link.lite',on?'on':'off');
};
const hour=new Date().getHours();
document.body.dataset.light=hour<6||hour>=19?'night':hour>=16?'sunset':'day';
const preload=async()=>{
  for(const url of new Set(roster.flatMap(c=>[c.avatar,c.illustration,c.skillImage]).filter(Boolean))){
    if(lite()||navigator.connection?.saveData)return;
    const image=new Image();
    image.fetchPriority='low';
    image.src=url;
    await image.decode().catch(()=>{});
  }
};
window.addEventListener('load',()=>setTimeout(preload,400),{once:true});

export function pat(img,level){
  if(lite())return;
  img.animate([{rotate:'0deg'},{rotate:level>9?'4deg':'2deg',translate:'0 6px'},
    {rotate:'-1deg',translate:'0 -3px'},{rotate:'0deg'}],{duration:440,easing:'ease-out'});
}
export function burst(dialog){
  dialog.querySelectorAll('i').forEach(p=>p.remove());
  if(lite())return;
  const count=dialog.dataset.type==='ultimate'?32:16;
  for(let i=0;i<count;i++){
    const p=document.createElement('i');
    dialog.append(p);
    const a=i*2*Math.PI/count;
    p.animate([{transform:'scale(.3)',opacity:0},{opacity:1,offset:.2},
      {transform:'translate('+Math.cos(a)*65+'vw,'+Math.sin(a)*60+'vh) rotate(225deg)',opacity:0}],
      {duration:920,delay:i%5*40,fill:'both',easing:'ease-out'});
  }
}

// 同头像不可区分。先保留原位，再按最近距离配对，仅移动显示层。
export async function slide(board,before,after){
  if(lite()||document.hidden||before.length!==after.length)return;
  const cells=[...board.children],old=before.flat(),next=after.flat();
  if(old.every((id,i)=>id===next[i]))return;
  const origins=new Map(),animations=[];
  old.forEach((id,i)=>{
    if(!id||id===next[i])return;
    if(!origins.has(id))origins.set(id,[]);
    origins.get(id).push(cells[i]);
  });
  next.forEach((id,i)=>{
    const from=origins.get(id);
    if(!from?.length||old[i]===id)return;
    const dest=cells[i];
    const distance=c=>Math.abs(c.offsetLeft-dest.offsetLeft)+Math.abs(c.offsetTop-dest.offsetTop);
    const src=from.reduce((a,b)=>distance(a)<distance(b)?a:b);
    from.splice(from.indexOf(src),1);
    const translate=(src.offsetLeft-dest.offsetLeft)+'px '+(src.offsetTop-dest.offsetTop)+'px';
    animations.push(dest.animate([{translate,scale:1},{scale:.86},{translate:'0px 0px',scale:1}],
      {duration:265,easing:'cubic-bezier(.2,.7,.3,1)'}).finished);
  });
  await Promise.allSettled(animations);
}
