// 只供 Mock 使用。冰晶锁定位置，遇到死局按需融化，保留引擎的路径规则。
import { predict } from './mock-board.js';

export function obstacles(s,event){
  const kind=s.challenge?.kind;
  if(!['ice','mist','boss'].includes(kind)||s.status!=='playing')return;
  const boss=kind==='boss',chapter=s.chapter||0;
  const occupied=s.board.flat().flatMap((v,i)=>v?[i]:[]);
  const n=s.board.length;
  function pick(count,excluded){
    const indices=occupied.filter(i=>!excluded.includes(i));
    const result=[];
    while(indices.length && result.length<count){
      result.push(indices.splice(Math.floor(Math.random()*indices.length),1)[0]);
    }
    return result;
  }
  if(event==='start' && kind!=='mist'){
    s.ice=pick(boss?3+chapter:Math.floor(n*.8),[]);
  }
  if(s.ice){
    s.ice=s.ice.filter(i=>occupied.includes(i));
    while(s.ice.length && !predict(s.board,1,s.ice).length)s.ice.pop();
  }
  if(kind!=='ice' && (event==='start'||event==='auto')){
    const protectedTiles=(s.tactics.forecast[0]||[]).map(p=>p.row*n+p.col);
    s.mist=pick(Math.min(Math.floor(occupied.length/4),boss?2+chapter:n),
      [...(s.ice||[]),...protectedTiles]);
    s.mistUntil=Date.now()+(boss?800+chapter*120:1200);
  }
}
