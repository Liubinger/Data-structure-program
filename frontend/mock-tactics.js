// 仅由 Mock 服务调用。技能、配对、步数、时钟和胜负在同一个版本中提交。
import { byId, links } from './characters.js';

import { route, move, predict, repair, drawRandom } from './mock-board.js';

import { cost, meter, reason } from './skill-rules.js';

export function initBattle({ids,upgraded},size) {
  const bonuses=links(ids).map(c=>c.id);
  return { ids, upgraded, bonuses, steps:size===6?26:44, manual:0, last:0,
    activeCount:0, ultimateCount:0, passive:0, assist:0, energy:0, ultimate:0, support:0,
    cool:{active:0,ultimate:0}, free:0, freeUntil:0, shields:Number(bonuses.includes('hug')),
    rescue:false, echo:0, chorus:0, turbo:0, field:0, pulses:0, forecast:[], note:'' };
}
const has=(t,key)=>t.bonuses.includes(key);
const chance=(s,base)=>drawRandom(s,'reward')<base+(has(s.tactics,'luck') ? 0.2 : 0);
function charge(t,key,amount,now) {
  const rate=1+(has(t,'compute') ? 0.2 : 0)+(t.turbo>now ? 0.5 : 0);
  t[key]=Math.min(key==='energy'?100:60,t[key]+Math.round(amount*rate));
}
function trigger(t,events,now) {
  for (const s of [byId[t.ids[1]].passiveSkill,byId[t.ids[2]].assistSkill]) {
    const {skillType,effect}=s;
    if(!events.includes(effect.trigger) || (skillType==='assist' && t.assist)) continue;
    charge(t,effect.meter,effect.amount,now);
    t[skillType]++;
  }
}

export function expire(db,now) {
  const s=db.state,t=s.tactics;
  if(s.status!=='playing' || (t.steps>0 && db.deadline>now)) return false;
  if(t.rescue) {
    t.rescue=false;
    t.steps+=3;
    db.deadline+=15000;
    s.remaining_seconds=Math.max(0,Math.ceil((db.deadline-now)/1000));
    t.note='最后的拥抱 · +3 步，+15 秒';
    if(db.deadline>now) return true;
  }
  s.status='lost';
  return true;
}

function pair(db,{p1,p2},now) {
  const s=db.state, b=s.board, t=s.tactics;
  if (![p1,p2].every(p=>Number.isInteger(p?.row)&&Number.isInteger(p.col)&&b[p.row]?.[p.col])
      || (p1.row===p2.row && p1.col===p2.col)) return '请选择两个不同的头像';
  if([p1,p2].some(p=>s.ice?.includes(p.row*b.length+p.col)))return '冰晶尚未融化';
  const path=route(b,p1,p2);
  const free=applyFeedback(t,b.length,!!path,now,!!s.cheats?.steps,!!s.challenge);
  if(!path) {
    expire(db,now);
    return {matched:false,path:null,reshuffled:false};
  }
  const points=(t.feverUntil>now?50:0)+(t.combo && t.chorus>now?200:100)+(free && has(t,'flash')?30:0);
  s.score+=points;
  t.note+=' +'+points+' 分';
  b[p1.row][p1.col]=b[p2.row][p2.col]=0;
  if(s.ice)s.ice=s.ice.filter(i=>![p1,p2].some(p=>
    Math.abs(p.row-Math.floor(i/b.length))+Math.abs(p.col-i%b.length)<=1));
  const reshuffled=repair(s);
  const predicted=t.forecast[0];
  const follows=predicted && [p1,p2].every(p=>[predicted[0],predicted.at(-1)].some(q=>q.row===p.row && q.col===p.col));
  t.forecast=follows && !reshuffled?t.forecast.slice(1):[];
  if(!b.some(line=>line.some(Boolean))) s.status='won';
  else expire(db,now);
  return {matched:true,path,reshuffled};
}

function pulse(s,now) {
  const t=s.tactics;
  if(!t.pulses || now<t.nextPulse) return '尚未到触发时间';
  const notes=[];
  while(t.pulses && now>=t.nextPulse) {
    t.pulses--;
    t.nextPulse+=4000;
    const moved=move(s,'field');
    if(moved) t.forecast=[];
    const extra=chance(s,.4);
    if(extra) t.steps++;
    notes.push((moved?'换位':'无可换位')+(extra?' +1 步':''));
  }
  t.note='唐笑 · '+notes.join(' / ');
  return {};
}

function cast(s,{type,target},now) {
  const t=s.tactics, actor=byId[t.ids[0]];
  const skill=type==='active'?actor.activeSkill:type==='ultimate'?actor.ultimateSkill:null;
  if(!skill) return '技能不存在';
  const blocked=reason(skill,t,now);
  if(blocked) return blocked;
  const {kind}=skill.effect, end=now+skill.duration*1000;
  const price=cost(skill,t);
  let note=skill.skillName;
  switch(kind) {
    case 'free': case 'double':
      t.free=kind==='free'?1:2;
      t.freeUntil=kind==='free'?Number.MAX_SAFE_INTEGER:end;
      break;
    case 'echo': case 'chorus': case 'turbo': t[kind]=end; break;
    case 'guide': case 'forecast':
      t.forecast=predict(s.board,(kind==='guide'?1:3)+Number(has(t,'beat')),s.ice);
      if(!t.forecast.length) return '暂无可用路径';
      break;
    case 'rotate': case 'region': case 'jam': case 'encore': case 'laugh': {
      const moved=move(s,kind,target);
      if(!moved && kind!=='encore') return '无法安全换位，请换个目标，未消耗能量';
      if(moved) t.forecast=[];
      if(kind==='jam') {
        if(chance(s,.3)) { t.steps++; note+=' · +1 步'; } else note+=' · 换位完成';
      }
      if(kind==='laugh') {
        if(chance(s,.3)) { t.shields++; note+=' · 护盾 +1'; } else note+=' · 换位完成';
      }
      if(kind==='encore') {
        if(chance(s,.5)) { t.steps+=3; note+=' · +3 步'; }
        else { t.shields+=2; note+=' · 护盾 +2'; }
      }
      break;
    }
    case 'field': t.field=end; t.pulses=3; t.nextPulse=now+4000; break;
    case 'charge': {
      const amount=Math.ceil((100-t.energy+price)*.6);
      if(target==='leader') {
        if(amount<=price) return '主角色能量充足，请改为辅助充能';
        t.energy+=amount;
        note+=' · 主角净增 '+(amount-price);
      }
      else if(target==='support' && !t.support) {
        t.support=Math.min(30,amount);
        note+=' · 辅助储能 +'+t.support;
      } else return '请先消耗辅助储能';
      break;
    }
    case 'shield': t.shields++; break;
    case 'rescue': t.rescue=true; break;
    default: return '技能未配置';
  }
  t[meter(skill)]-=price;
  t.cool[type]=t.noCooldown?0:now+skill.cooldown*1000;
  t[type+'Count']++;
  if(type==='active') trigger(t,['cast'],now);
  t.note=note;
  return {};
}

export function tacticalPlay(db,action,body,now=Date.now()) {
  const s=db.state,t=s.tactics;
  switch(action) {
    case 'abandon':
      s.status='lost';
      return {};
    case 'match': return pair(db,body,now);
    case 'skill': return cast(s,body,now);
    case 'pulse': return pulse(s,now);
    case 'hint': {
      if(!s.hints_left) return '提示已用完';
      t.forecast=predict(s.board,has(t,'beat')?2:1,s.ice);
      if(!t.forecast.length)return '暂无推荐路径';
      s.hintLock=t.forecast[0];
      s.hints_left--;
      t.note='推荐路径 · 请手动配对';
      return {pair:[t.forecast[0][0],t.forecast[0].at(-1)]};
    }
    case 'shuffle':
      if(!s.shuffles_left || !move(s,'shuffle')) return '无法重排';
      s.shuffles_left--;
      t.forecast=[];
      t.note='已重排';
      return {};
    default: return '未知操作';
  }
}

// 只处理配对结果，不接收棋盘或决定配对是否合法。
function applyFeedback(t,size,matched,now,unlimited,timed) {
  if(!matched) {
    if(t.shields) { t.shields--; t.note='守护生效 · 未扣步数'; }
    else if(unlimited) t.note='无限步数';
    else { t.steps--; t.note='无法相连 · −1 步'; }
    t.last=0;
    trigger(t,['miss'],now);
    t.combo=false;
    return 0;
  }
  const free=t.free>0 && now<t.freeUntil;
  if(free) t.free--; else if(!unlimited) t.steps--;
  const windowMs=(t.echo>now?9000:4500)+(has(t,'beat')?1500:0);
  const combo=t.last>0 && now-t.last<windowMs;
  const perfect=timed && t.last>0 && now-t.last<=1000;
  t.perfect=!!perfect;
  t.comboUntil=now+windowMs;
  t.last=now;
  if(perfect)charge(t,'energy',5,now);
  charge(t,'energy',10+(combo?4+(has(t,'duet')?3:0)+(t.echo>now?6:0):0),now);
  charge(t,'ultimate',combo?8:6,now);
  t.manual++;
  const events=['manual'];
  if(combo) events.push('combo');
  if(t.manual===1) events.push('first');
  if(t.manual===3) events.push('third');
  if(t.manual%2===0) events.push('even');
  if(t.manual>=size**2/4) events.push('half');
  if(t.manual>=size**2*3/8) events.push('quarter');
  trigger(t,events,now);
  if(t.support) {
    charge(t,'ultimate',Math.min(t.support,10),now);
    t.support=Math.max(0,t.support-10);
  }
  t.combo=!!combo;
  t.note=[perfect && '完美 +5 能量',combo && '连击',free && '免费配对'].filter(Boolean).join(' · ');
  return free;
}

// 正式剧情的本机技能记录。只消费一次已完成的 match 响应，不在刷新快照时补算。
export function practiceMatch(run,size,matched,now=Date.now()) {
  applyFeedback(run,size,matched,now,false,true);
}

export function practiceCast(run,type,target,now=Date.now()) {
  if(!run.practice) return '技能状态未就绪';
  return cast({tactics:run},{type,target},now);
}
