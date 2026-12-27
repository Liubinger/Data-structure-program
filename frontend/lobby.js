import { pat } from './presentation.js';
import { developer, demo, environment } from './mode.js';
import { roster,byId } from './characters.js';
import { chapters,greetings } from './chapters.js';
import { profile, readSlot, loadSlot, love, unlocked, save } from './skills.js';
import { voice,stopVoice, changeMusic } from './sound.js';
import { showSlots, titles } from './album.js';
import { kinds,rules,dayKey } from './challenge.js';
const $=id=>document.getElementById(id);
export let selectedChapter;
const choiceKey='link.selected.'+environment;
const local=$('localSlot');
function syncSlots(value) {
  showSlots();
  local.replaceChildren(...[...$('slot').options].filter(o=>o.value).map(o=>o.cloneNode(true)));
  local.value=value || '1';
  $('slot').value=local.value;
  loadSlot(local.value);
  host();
  $('continueGame').hidden=!profile.checkpoint;
  $('exportSave').disabled=!readSlot(local.value);
}
function host(id=profile.host||'anon'){
  const c=unlocked(byId[id])?byId[id]:byId.anon;
  const img=$('host').querySelector('img');
  img.src=profile.costumes?.[c.id] && ['anon','tomori'].includes(c.id)?'./assets/cast/'+c.id+'-alt-full.png':c.illustration;
  img.alt=c.name;
  $('host').querySelector('span').textContent=c.name+'　/　'+(titles[profile.collection?.title]||c.series);
  $('host').dataset.id=c.id;
}
document.addEventListener('hostchange',()=>host());
$('host').onclick=()=>{
  const id=$('host').dataset.id;
  pat($('host').querySelector('img'),love(id));
  voice(id,love(id)>=10?'line:'+greetings[id]:'touch',true);
};
setInterval(()=>{
  if(document.hidden || $('home').hidden || profile.host || document.querySelector('dialog[open]'))return;
  const group=roster.filter(unlocked);
  host(group[(group.findIndex(c=>c.id===$('host').dataset.id)+1)%group.length].id);
},10000);
export function lobby(){
  selectedChapter=undefined;
  $('bossChapter').replaceChildren(...chapters.map((c,i)=>new Option('首领 0'+(i+1)+' · '+c.title,i)));
  if(developer)return;
  syncSlots(sessionStorage.getItem(choiceKey));
  scene(0);
}
export function begin(index){
  selectedChapter=index;
  $('home').hidden=true;
  $('login').hidden=false;
  $('variant').value='story';
  $('variant').onchange();
  $('nickname').focus();
  const id=$('host').dataset.id;
  pat($('host').querySelector('img'),love(id));
  voice(id,love(id)>=10?'line:'+greetings[id]:'select',true);
}
$('begin').onclick=()=>begin(0);
$('continueGame').onclick=()=>begin(undefined);
$('backHome').hidden=developer;
$('backHome').onclick=()=>{
  $('login').hidden=true;
  $('home').hidden=false;
  lobby();
};
$('devLink').hidden=!demo;
$('variant').hidden=!demo;
$('variant').onchange=()=>{
  const daily=$('variant').value==='daily';
  $('dailyInfo').hidden=!daily;
  if(daily){
    const best=readSlot($('slot').value)?.records?.['day-'+dayKey()]?.score;
    $('dailyInfo').textContent='160 秒 · 每 3 秒重排 · '+(best?'今日最佳 '+best+' 分':'今天还未通关');
  }
  $('bossChapter').hidden=$('variant').value!=='boss';
  $('custom').hidden=$('variant').value!=='custom';
  for(const input of $('custom').querySelectorAll('input')) input.setCustomValidity('');
  const fixed=['endless','daily','custom','training'].includes($('variant').value);
  $('entry').querySelector('.levels').classList.toggle('fixed',fixed);
  $('tempo').classList.toggle('fixed',fixed);
  $('variant').title=({daily:'每日同盘 · 160 秒 · 3 秒重排',endless:'连胜后自动进入下一轮',solo:'主角入盘，只有四次额外操作',custom:'0 秒关闭定时重排'})[$('variant').value]||'随机开盘';
};
for(const c of roster){
  const label=document.createElement('label'),box=document.createElement('input');
  box.type='checkbox';box.checked=true;box.value=c.id;
  label.append(box,c.name);
  $('pool').append(label);
  $('debugRole').add(new Option(c.name,c.id));
}
$('slot').onchange=()=>{
  selectedChapter=undefined;
  if($('variant').value==='daily')$('variant').onchange();
  if($('slot').value) sessionStorage.setItem(choiceKey,$('slot').value);
};
export function options(){
  const kind=$('variant').value;
  return {kind,boss:+$('bossChapter').value,round:1,size:+$('dimension').value,seconds:+$('seconds').value,
    interval:+$('frequency').value,pool:[...$('pool').querySelectorAll(':checked')].map(b=>b.value)};
}
export function describe(level,option){
  const r=rules(level,option);
  if(r.kind==='training')return {...r,label:'训练 · 不限时步 · 不计成绩和好感'};
  return {...r,label:kinds[r.kind]+' · '+r.size+'×'+r.size+' · '+r.steps+' 步 · '+r.seconds+' 秒'+(r.interval?' · 每 '+r.interval+' 秒重排':'')};
}
$('chapters').onclick=()=>{
  const root=$('shelf').querySelector('article');
  root.replaceChildren();
  chapters.forEach((chapter,i)=>{
    const b=document.createElement('button'), rec=profile.records?.[i];
    b.disabled=i>0 && profile.album?.[i-1]==null && profile.album?.[i]==null;
    b.textContent='0'+(i+1)+'　'+chapter.title+'　'+(b.disabled?'未解锁':rec?'★'.repeat(rec.stars)+'　'+rec.score+' 分':'进入');
    b.onclick=()=>{$('shelf').close();begin(i);};
    root.append(b);
  });
  $('shelf').showModal();
};
for(const id of ['shelf','files','debugPanel']) $(id).querySelector('.close').onclick=()=>$(id).close();
$('manage').onclick=()=>{$('fileInfo').textContent='';$('files').showModal();};
local.onchange=()=>{sessionStorage.setItem(choiceKey,local.value);syncSlots(local.value);};
const backupKey=slot=>'link.backup.'+environment+'.'+slot;
function backup(slot){
  const current=readSlot(slot);
  if(!current)return false;
  localStorage.setItem(backupKey(slot),JSON.stringify(current));
  return true;
}
$('backup').onclick=()=>{
  try{$('fileInfo').textContent=backup(local.value)?'已备份当前槽位':'槽位为空';}
  catch{$('fileInfo').textContent='备份失败，请检查本机空间';}
};
$('rollback').onclick=()=>{
  const slot=local.value;
  try{
    const previous=localStorage.getItem(backupKey(slot));
    if(!previous){$('fileInfo').textContent='本槽位没有备份';return;}
    if(!confirm('恢复备份？当前记录会成为新的备份。'))return;
    backup(slot);
    localStorage.setItem('link.party.'+environment+'.album.1.'+slot,previous);
    syncSlots(slot);
    $('fileInfo').textContent='已恢复本机存档 '+slot;
  }catch{$('fileInfo').textContent='恢复失败，请检查本机空间';}
};
$('exportSave').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,data:readSlot(local.value)})],{type:'application/json'}));
  a.download='LinkLink-'+local.value+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('importSave').onchange=async e=>{
  const file=e.target.files[0], slot=local.value;
  if(!file)return;
  try{
    if(file.size>100000)throw Error();
    const {version,data}=JSON.parse(await file.text());
    const num=x=>Number.isSafeInteger(x)&&x>=0&&x<1e8;
    const teamOk=a=>Array.isArray(a)&&a.length===3&&new Set(a).size===3&&a.every(id=>byId[id]?.wins<=data.wins);
    const object=v=>v && typeof v==='object' && !Array.isArray(v);
    if(!object(data)||!object(data.affection))throw Error();
    for(const key of ['stats','awards','album','checkpoint','presets','records','costumes','collection','mailbox']){
      if(data[key]!=null && !object(data[key]))throw Error();
    }
    const known=id=>typeof id==='string' && Object.hasOwn(byId,id);
    const choice=(v,i)=>v==null || (num(v)&&!!chapters[i]?.choices[v]);
    if(Object.entries(data.collection||{}).some(([key,v])=>
      !(known(key)||['title','perfect','endings'].includes(key)) || !num(v) ||
      v>(key==='endings'?7:key==='perfect'?1:3)))throw Error();
    if(Object.entries(data.mailbox||{}).some(([k,v])=>k==='cards'
      ? !Array.isArray(v)||v.length>366||v.some(x=>typeof x!=='string'||!/^\d{2}-\d{2}$/.test(x))
      : !num(v)||(k!=='failures'&&(!known(k)||v>3))))throw Error();
    if(data.host!=null && !known(data.host))throw Error();
    if(Object.keys(data.affection).some(id=>!known(id))||
       Object.entries(data.stats||{}).some(([id,s])=>!known(id)||!object(s)||!num(s.wins)||!num(s.games)||!num(s.best)||s.wins>s.games)||
       Object.entries(data.album||{}).some(([i,v])=>!choice(v,i))||
       Object.values(data.awards||{}).some(v=>!Number.isSafeInteger(v))||
       Object.entries(data.costumes||{}).some(([id,v])=>!known(id)||typeof v!=='boolean'))throw Error();
    if(version!==1||!num(data.wins)||!teamOk(data.team)||!data.affection||
       Object.values(data.presets||{}).some(a=>!teamOk(a))||
       Object.values(data.affection).some(v=>!num(v))||
       (data.checkpoint && (!num(data.checkpoint.index)||!chapters[data.checkpoint.index]||!Array.isArray(data.checkpoint.choices)||!data.checkpoint.choices.every(choice))))throw Error();
    const clean={team:data.team,wins:data.wins,affection:data.affection};
    for(const key of ['stats','awards','album','checkpoint','presets','records','host','costumes','collection','mailbox']){
      if(data[key]!=null)clean[key]=data[key];
    }
    if(Object.values(clean.records||{}).some(r=>!num(r?.stars)||r.stars>3||!num(r.score)||!num(r.round))) throw Error();
    if(!confirm('替换本机存档 '+slot+'？'))return;
    backup(slot);
    localStorage.setItem('link.party.'+environment+'.album.1.'+slot,JSON.stringify(clean));
    syncSlots(slot);$('fileInfo').textContent='已导入存档 '+slot;
  }catch{$('fileInfo').textContent='导入失败，请检查文件格式与存储空间。';}
  finally{e.target.value='';}
};
$('full').hidden=!document.fullscreenEnabled;
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.addEventListener('fullscreenchange',()=>$('full').textContent=document.fullscreenElement?'全屏退出':'全屏');
$('voices').onclick=()=>openVoice();
function openVoice(id){
  document.querySelector('#login .soundButton').click();
  $('voiceRoom').open=true;
  $('genre').value='all';$('genre').onchange();
  if(id){$('voiceActor').value=id;$('voiceActor').onchange();}
}
export function scene(i){
  document.body.dataset.scene=['class','roof','dusk','music','music','night'][i]||'class';
  changeMusic(['after-school','stars','rain','rain','after-school','stars'][i]);
}
export function debug(game,invoke){
  if(!developer)return;
  $('debugOpen').hidden=false;
  const dialog=$('debugPanel'),role=$('debugRole');
  const update=()=>{
    const s=game();
    dialog.querySelector('pre').textContent=s?JSON.stringify({revision:s.revision,steps:s.tactics?.steps,energy:s.tactics?.energy,
      cheats:s.cheats,noCooldown:s.tactics?.noCooldown})+'\n'+s.board.map(r=>r.join(' ')).join('\n'):'请先开局';
    for(const b of dialog.querySelectorAll('[data-cmd]'))b.disabled=s?.status!=='playing';
    $('debugLove').value=love(role.value);
  };
  $('debugOpen').onclick=()=>{update();dialog.showModal();};
  role.onchange=update;
  $('setLove').onclick=()=>{
    if(!$('debugLove').checkValidity())return;
    profile.affection[role.value]=+$('debugLove').value;save();
    $('debugMsg').textContent='已更新，下局应用技能强化';
  };
  $('playRole').onclick=()=>openVoice(role.value);
  for(const b of dialog.querySelectorAll('[data-cmd]'))b.onclick=()=>{dialog.close();invoke(b.dataset.cmd);};
  for(const b of dialog.querySelectorAll('[data-fault]'))b.onclick=()=>{
    sessionStorage.setItem('link.inject',b.dataset.fault);$('debugMsg').textContent='已设置 · '+b.textContent;
  };
}
