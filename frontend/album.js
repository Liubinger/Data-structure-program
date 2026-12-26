import { routes, finales } from './routes.js';
import { save, unlocked, profile, readSlot, love, badges } from './skills.js?v=encore21';
import { byId, roster } from './characters.js?v=encore21';
import { chapters, second } from './chapters.js?v=encore21';
import { voice, stopVoice } from './sound.js?v=encore21';

export function showSlots() {
  const select = document.querySelector('#slot');
  select.replaceChildren();
  for (const n of ['1','2','3']) {
    const data = readSlot(n);
    const label = data ? '通关 ' + data.wins + ' 次 · ' + byId[data.team[0]].name : '新进度';
    select.add(new Option('本机存档 ' + n + '　' + label, n));
  }
  select.add(new Option('仅本次游玩',''));
}

const dialog = document.querySelector('#album');
const body = dialog.querySelector('article');
const tabs = [...dialog.querySelectorAll('nav button')];
function node(tag,text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function action(label,fn) {
  const button = node('button',label);
  button.onclick = fn;
  return button;
}
function lines(parent,script) {
  for (const [id,text] of script) {
    const row = node('p','');
    row.append(node('b',byId[id]?.name || '我'), '　'+text);
    if (byId[id]) row.append(action('▷ 试听',()=>voice(id,'line:'+text,true)));
    parent.append(row);
  }
}
function archive() {
  const strip = node('div','');
  strip.className = 'faces';
  const detail = node('section','');
  function inspect(c) {
    stopVoice();
    for (const button of strip.children) button.setAttribute('aria-pressed',button.dataset.person===c.id);
    const s = profile.stats?.[c.id];
    const points = love(c.id);
    const picture = new Image();
    picture.src = c.illustration;
    picture.alt = c.name;
    const bio = node('div','');
    detail.replaceChildren(picture,bio);
    bio.append(node('small',c.series+'　/　'+c.rarity),node('h3',c.name+' · '+c.role));
    if (!unlocked(c)) return bio.append(node('p','通关 '+c.wins+' 次后解锁'));
    const rate = s?.games ? Math.round(100*s.wins/s.games)+'%' : '—';
    bio.append(node('p','出战 '+(s?.games||0)+'　胜率 '+rate+'　最高连击 '+(s?.best||0)),
      node('b',['初识','熟悉','朋友','亲密','挚友'][[3,6,10,20].filter(n=>points>=n).length]+' · 好感 '+points+(points>=20?'　「'+c.name+'的挚友」':'')),
      node('p','3 支线　6 技能强化　10 问候　15 后日谈　20 称号'),
      node('p','技能触发 '+(s?.casts||0)+' 次'),
      action('▷ 互动语音',()=>voice(c.id,'touch',true)),
      action(profile.host===c.id?'已设为看板':'设为看板',()=>{
        profile.host=c.id;save();inspect(c);document.dispatchEvent(new Event('hostchange'));
      }));
    if(['tomori','anon'].includes(c.id)) {
      const alternate=profile.costumes?.[c.id];
      if(alternate) picture.src='./assets/cast/'+c.id+'-alt-full.png';
      bio.append(action(alternate?'换回默认':'切换服装',()=>{
        profile.costumes ??= {};
        profile.costumes[c.id]=!alternate;
        save();inspect(c);document.dispatchEvent(new Event('hostchange'));
      }));
    }
    for (const skill of [c.activeSkill,c.ultimateSkill,c.passiveSkill,c.assistSkill]) {
      bio.append(node('p',skill.skillName+' · '+skill.description));
    }
    for (const [n,[title,...text]] of [[3,c.dialogue],[15,second[c.id]]]) {
      const block = node('details','');
      block.append(node('summary',title+'　/　好感 '+n));
      if (points>=n) lines(block,text.map(t=>[c.id,t]));
      else block.append(node('p','还差 '+(n-points)+' 点好感'));
      bio.append(block);
    }
  }
  for (const c of roster) {
    const button = action('',()=>inspect(c));
    button.dataset.person = c.id;
    const image = new Image();
    image.src = c.avatar;
    image.alt = c.name;
    button.append(image);
    button.classList.toggle('locked',!unlocked(c));
    strip.append(button);
  }
  body.append(strip,detail);
  inspect(byId[profile.team[0]]);
}
function memories() {
  chapters.forEach((chapter,i)=>{
    const choice = chapter.choices[profile.album?.[i]];
    const item = node('details','');
    item.append(node('summary','0'+(i+1)+'　'+chapter.title+(choice?'':'　·　通关并选择后解锁')));
    if (choice) {
      const [answer,...reply] = choice;
      lines(item,[...chapter.intro,...chapter.end,['player',answer],reply]);
    } else item.append(node('p','尚未收录'));
    body.append(item);
  });
}
function achievements() {
  const count = Object.keys(profile.awards || {}).length;
  body.append(node('h3','已获得 '+count+' / '+Object.keys(badges).length));
  for (const [id,title] of Object.entries(badges)) {
    const when = profile.awards?.[id];
    const hidden = ['band','laugh','twins','debug'].includes(id);
    body.append(node('p',when ? '✦　'+title+'　'+new Date(when).toLocaleDateString() :
      '◇　'+(hidden?'隐藏彩蛋':title)));
  }
}
export const titles=['','初次合奏','完美节拍','写信的人'];
function collection(){
  const book=profile.collection??={};
  const ready=[true,profile.wins>0,book.perfect,book.endings===7];
  body.append(node('h3','主页称号'));
  titles.forEach((title,i)=>{
    const button=action((title||'显示作品')+(ready[i]?'':' · '+['','首次通关','SSS','全结局'][i]),()=>{
      book.title=i;
      save();
      document.dispatchEvent(new Event('hostchange'));
      tabs[3].click();
    });
    button.disabled=!ready[i];
    button.setAttribute('aria-pressed',(book.title||0)===i);
    body.append(button);
  });
  body.append(node('h3','终章来信'));
  finales.forEach(([title,id,text],i)=>{
    if(book.endings&(1<<i)){
      body.append(node('b',title));
      lines(body,[[id,text]]);
    }else body.append(node('p','未收录 · '+['第二项少于三次','第二项至少三次','从第一项开始交替选择六章'][i]));
  });
  body.append(node('h3','个人相册 · 以该角色带队通关角色挑战'));
  for(const c of roster){
    const r=routes[c.id],mask=book[c.id]||0;
    const card=node('details','');
    const title=node('summary',c.name+' · '+r[0]+'　'+(mask===3?2:Number(!!mask))+'/2');
    card.append(title);
    if(mask){
      const photo=new Image();
      photo.src=c.illustration;
      photo.alt=c.name;
      card.append(photo);
      lines(card,[[c.id,r[1]]]);
      for(const i of [0,1])if(mask&(1<<i))lines(card,[['me',r[2+i*2]],[c.id,r[3+i*2]]]);
      if(mask===3 && love(c.id)>=3)lines(card,[[c.id,r[6]]]);
      else card.append(node('p','收齐两个回答且好感 ≥ 3，解锁私语'));
    }else card.append(node('p','尚未取得相片'));
    body.append(card);
  }
}
tabs.forEach((tab,i)=>tab.onclick=()=>{
  stopVoice();
  tabs.forEach(b=>b.setAttribute('aria-pressed',b===tab));
  body.replaceChildren();
  [archive,memories,achievements,collection][i]();
});
for (const b of document.querySelectorAll('.albumOpen')) b.onclick=()=>{
  tabs[Number(b.dataset.tab)||0].click();
  dialog.showModal();
};
dialog.querySelector('.close').onclick=()=>dialog.close();
dialog.onclose=stopVoice;
