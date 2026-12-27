// 一次解码音效合集。索引使用原始 32 kHz 采样点，播放时换算为秒。
import { cast } from './chapters.js';
const panel = document.querySelector('#soundPanel');
const music = new Audio();
music.loop = true;
music.onerror=()=>document.dispatchEvent(new CustomEvent('mediafail',{detail:music.src}));
music.preload = 'none';

const settings = { music: 24, effects: 52, voice: 80, muted: false };
try { Object.assign(settings, JSON.parse(localStorage.getItem('link.volume'))); } catch {}
let context, bus, backing, bank, index, loading, duckTimer;
let streak = 0, last = 0, second, cooldown;
const played = new Map();
const sources = new Set();
const icons = document.querySelectorAll('.soundButton');
const speech = new Audio();
let voices, pending, preview, nextIdle = 0;
const room = document.querySelector('#voiceRoom');
const actor = document.querySelector('#voiceActor');
const list = document.querySelector('#voiceList');
const info = document.querySelector('#voiceInfo');
const ready = fetch('./audio/voices/manifest.json', {cache:'no-store'})
  .then(response => response.ok ? response.json() : {})
  .catch(() => ({})).then(data => {
    voices = data;
    for (const [id, events] of Object.entries(data)) {
      if (cast[id]) actor.add(new Option(cast[id].name + ' · ' + Object.values(events).flat().length + ' 条',id));
    }
    renderList();
  });

function renderList() {
  list.replaceChildren();
  const group=document.querySelector('#genre').value;
  const files=Object.entries(voices[actor.value] || {}).filter(([event])=>{
    const category=event.startsWith('line:')?'story':['select','idle','touch','unlock','affection','join','leader'].includes(event)?'social':'battle';
    return group==='all'||category===group;
  }).flatMap(([,paths])=>paths).sort();
  info.textContent = files.length ? '点击试听，再点一次停止' : '暂无可用录音';
  for (const path of files) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = path.split('/')[1];
    button.setAttribute('aria-pressed','false');
    button.onclick = () => {
      const same = preview === button;
      stopVoice();
      if (same) return;
      if (settings.muted || !settings.voice) {
        info.textContent = '请取消静音并调高角色语音音量';
        return;
      }
      preview = button;
      button.setAttribute('aria-pressed','true');
      info.textContent = '正在试听 · 再点一次停止';
      playFile(path);
    };
    list.append(button);
  }
  list.scrollTop = 0;
}
document.querySelector('#genre').onchange=renderList;
actor.onchange = () => { stopVoice(); renderList(); };
function finishPreview() {
  if (!preview) return;
  preview.setAttribute('aria-pressed','false');
  preview = null;
  info.textContent = '点击试听，再点一次停止';
}
panel.addEventListener('close',()=>{ if (preview) stopVoice(); room.open=false; });
room.ontoggle = () => { if (!room.open && preview) stopVoice(); };
const caption=document.querySelector('#captionLine');
function hideCaption(){caption.hidden=true;document.body.classList.remove('voicing');}
speech.onended=()=>{finishPreview();hideCaption();mix();};
speech.onpause=()=>{hideCaption();mix();};
speech.onerror = () => {
  if (preview) { finishPreview(); info.textContent='播放失败，请检查音频文件'; }
};

const cache=new Map(), recent=new Map();
let ticket=0, buffering=false, currentActor;
async function clip(path){
  const url='./audio/voices/'+path.split('/').map(encodeURIComponent).join('/');
  if(cache.has(path)){
    const hit=cache.get(path);
    cache.delete(path);
    cache.set(path,hit);
    return hit;
  }
  const response=await fetch(url);
  if(!response.ok)throw Error('语音加载失败');
  const blob=await response.blob();
  if(cache.has(path))return cache.get(path);
  const local=URL.createObjectURL(blob);
  cache.set(path,local);
  const limit=document.documentElement.hasAttribute('data-lite')?4:24;
  while(cache.size>limit){
    const key=cache.keys().next().value;
    URL.revokeObjectURL(cache.get(key));
    cache.delete(key);
  }
  return local;
}
async function playFile(path) {
  const current=++ticket;
  buffering=true;
  let source;
  try { source=await clip(path); }
  catch {
    document.dispatchEvent(new CustomEvent('mediafail',{detail:path}));
    if(current===ticket){buffering=false;finishPreview();info.textContent='录音加载失败，请重试';}
    return;
  }
  if(current!==ticket)return;
  buffering=false;
  const text=path.split('/')[1].split(' · ').at(-1).replace(/（另一条素材）$/,'');
  caption.textContent=cast[path.split('/')[0]].name+'　'+text;
  const spoken=document.querySelector('#spoken');
  spoken.textContent=path.split('/')[0]===document.querySelector('#partnerPhoto').dataset.id?text:caption.textContent;
  currentActor=path.split('/')[0];
  speech.onplaying=()=>{
    mix();
    if(settings.subtitles!==false && !preview && document.querySelector('#cinema').hidden)caption.hidden=false;
    document.body.classList.add('voicing');
  };
  speech.src=source;
  speech.play().catch(error => {
    if (error.name !== 'AbortError') finishPreview();
  });
}

export const speaking = () => Boolean(pending) || buffering || !speech.paused;

export function stopVoice() {
  ticket++;
  buffering=false;
  hideCaption();
  pending = null;
  finishPreview();
  speech.pause();
}

export function voice(id, event, interrupt = false) {
  if (!id || document.hidden || settings.muted || !settings.voice || (preview && panel.open)) return;
  if (interrupt) stopVoice();
  if (speaking()) return;
  if (!voices) {
    const token = pending = {};
    ready.then(() => {
      if (pending !== token) return;
      pending = null;
      voice(id,event);
    });
    return;
  }
  const files = voices[id]?.[event];
  if (!files?.length) return;
  const key=id+'/'+event;
  const previous=recent.get(key);
  if(!interrupt && files.length===1 && Date.now()-previous?.at<3200)return;
  const pool=files.length>1?files.filter(x=>x!==previous?.path):files;
  const lastSpoken=pool[Math.floor(Math.random()*pool.length)];
  recent.set(key,{path:lastSpoken,at:Date.now()});
  playFile(lastSpoken);
}

function mix() {
  const silent = settings.muted || document.hidden;
  speech.volume = settings.voice / 100 * ((settings.gains?.[currentActor]??100)/100);
  if (silent || !settings.voice) stopVoice();
  if (context) {
    const at = context.currentTime;
    bus.gain.setTargetAtTime(silent ? 0 : settings.effects / 100, at, .012);
    backing.gain.setTargetAtTime(silent ? 0 : settings.music / 100 * ((duckTimer || !speech.paused) ? .42 : 1), at, .08);
    if (silent || !settings.music) music.pause();
    else if (music.paused) music.play().catch(() => {});
  }
  for (const icon of icons) {
    if(icon.closest('#home'))continue;
    icon.classList.toggle('silent',settings.muted);
    icon.title = settings.muted ? '声音设置（已静音）' : '声音设置';
  }
  panel.querySelector('#mute').textContent = settings.muted ? '取消静音' : '全部静音';
}
const track = document.querySelector('#track');
track.value = settings.track || 'after-school';
if (!track.value) track.selectedIndex = 0;
music.src = './audio/' + track.value + '.mp3';
const autoMusic=document.querySelector('#autoMusic');
autoMusic.setAttribute('aria-pressed',settings.auto!==false);
autoMusic.onclick=()=>{
  settings.auto=settings.auto===false;
  autoMusic.setAttribute('aria-pressed',settings.auto);
  persist();
};
export function changeMusic(name){
  if(settings.auto===false || !name || track.value===name)return;
  track.value=name;
  music.src='./audio/'+name+'.mp3';
  mix();
}
track.onchange = () => {
  settings.auto=false;
  autoMusic.setAttribute('aria-pressed',false);
  settings.track = track.value;
  music.src = './audio/' + settings.track + '.mp3';
  persist();
  resume();
};
function persist() {
  try { localStorage.setItem('link.volume',JSON.stringify(settings)); } catch {}
  mix();
}
function resume() {
  if (document.hidden || settings.muted) return;
  try {
    if (!context) {
      context = new AudioContext();
      const level=context.createDynamicsCompressor();
      level.threshold.value=-18;
      level.ratio.value=3;
      level.attack.value=.006;
      level.release.value=.17;
      context.createMediaElementSource(speech).connect(level).connect(context.destination);
      bus = context.createGain();
      backing = context.createGain();
      bus.gain.value = backing.gain.value = 0;
      bus.connect(context.destination);
      backing.connect(context.destination);
      context.createMediaElementSource(music).connect(backing);
      loading = Promise.all([
        fetch('./audio/effects.json?v=sakiko').then(r=>r.json()),
        fetch('./audio/effects.wav').then(r=>r.arrayBuffer()).then(b=>context.decodeAudioData(b))
      ]).then(([map,buffer])=>{index=map; bank=buffer;}).catch(()=>{
        document.dispatchEvent(new CustomEvent('mediafail',{detail:'音效合集'}));
        panel.querySelector('p').textContent='音效加载失败，请刷新页面。';
      });
    }
    if (context.state !== 'running') context.resume().catch(()=>{});
    if (music.paused || !settings.music) mix();
  } catch { panel.querySelector('p').textContent='此浏览器未启用音频播放。'; }
}

export function play(name, volume=1, gap=70) {
  if (!loading || document.hidden || settings.muted || !settings.effects) return;
  const now = performance.now();
  if (now - (played.get(name) ?? -Infinity) < gap) return;
  played.set(name,now);
  loading.then(()=>{
    if (!bank || !index[name] || settings.muted || document.hidden ||
        performance.now()-now>450 || sources.size>=7) return;
    const [offset,size] = index[name];
    const src = context.createBufferSource();
    src.buffer = bank;
    const gain = context.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(bus);
    src.onended = ()=>{ sources.delete(src); src.disconnect(); gain.disconnect(); };
    sources.add(src);
    src.start(0,offset/32000,size/32000);
  });
}

export function accent(name) {
  play(name);
  clearTimeout(duckTimer);
  duckTimer=setTimeout(()=>{duckTimer=null;mix();},1150);
  mix();
}

export function onPair(matched,combo,leader) {
  const now=performance.now();
  streak=matched ? ((combo ?? (now-last<4500)) ? streak+1 : 1) : 0;
  last=now;
  const event = !matched ? 'miss' : streak===1 ? 'match' : streak>=4 ? 'combo_high' : 'combo';
  // 帧更新先播支援和警告，避免普通消除只播出半个音节。
  if (leader) pairReaction = {leader,event:leader==='taffy' && matched && streak>=6 ? 'tang_laugh' : event};
  if (!matched) return play('tile_miss',.7);
  play(streak===1?'tile_match':streak>5?'combo_high':'combo_0'+streak,.85);
}

let pairReaction;
// 只比较已经确认的两帧，刷新、暂停及重复同步不重播结算或被动音效。
export function onState(previous,state,leader) {
  const reaction = pairReaction;
  pairReaction = null;
  if (previous?.game_id!==state.game_id) {
    streak=last=0;
    nextIdle=Date.now()+30000;
    second=cooldown=undefined;
    if(state.status==='playing' && !state.revision) {
      play('game_start',.6);
      voice(state.tactics?.ids[0] ?? leader,'start',true);
    }
    return;
  }
  if(previous.status==='playing' && state.status!=='playing') {
    accent(state.status==='won'?'victory':'defeat');
    voice(state.tactics?.ids[0] ?? leader,state.status==='won'?'win':'lose',true);
    return;
  }
  const a=previous.tactics,b=state.tactics;
  if(!a || !b || state.revision===previous.revision) {
    if (reaction) voice(reaction.leader,reaction.event);
    return;
  }
  if (a.assist<b.assist) voice(b.ids[2],'assist',true);
  else if (b.steps<=3 && a.steps>3) voice(b.ids[0],'low_steps',true);
  else if (a.ultimate<60 && b.ultimate===60) voice(b.ids[0],'energy_full',true);
  else if (state.hints_left<previous.hints_left) voice(b.ids[0],'hint',true);
  else if (state.shuffles_left<previous.shuffles_left) voice(b.ids[0],'shuffle',true);
  else if (a.passive<b.passive && b.passive%3===1 && !speaking()) voice(b.ids[1],'passive');
  else if (reaction) voice(reaction.leader,reaction.event);
  if (a.rescue && !b.rescue) accent('emergency_save');
  else if (b.ids[0]==='soyo' && a.activeCount<b.activeCount) play('tile_rotate',.4);
  else if (b.ids[0]==='soyo' && a.ultimateCount<b.ultimateCount) play('shuffle',.4);
  else if (b.steps<=3 && a.steps>3) play('steps_warning');
  else if (a.shields>b.shields) play('shield_break');
  else if (a.shields<b.shields) play('shield_gain',.5);
  else if (a.pulses>b.pulses) play('tile_move',.65);
  else if (a.assist<b.assist) play('skill_assist',.55);
  else if (a.ultimate<60 && b.ultimate===60) play('energy_full',.45);
  else if (a.energy<30 && b.energy>=30) play('skill_ready',.42);
  else if (a.passive<b.passive) play('skill_passive',.21,2500);
}
export function onClock(seconds,tactics,leader) {
  if (seconds===second) return;
  second=seconds;
  if (seconds===15) {
    play('time_warning',.7);
    voice(tactics?.ids[0] ?? leader,'low_time',true);
  }
  else if (seconds>0 && seconds<=10) play('time_tick',.32);
  if(!tactics) return;
  if (seconds>25 && Date.now()>=nextIdle && !document.hidden && !document.querySelector('dialog[open]')) {
    voice(tactics.ids[0],'idle');
    nextIdle=Date.now()+45000;
  }
  const remaining=tactics.cool.active-Date.now();
  if(cooldown>0 && remaining<=0 && tactics.energy>=30) play('skill_cooldown',.35);
  cooldown=remaining;
}

for (const event of ['pointerdown','keydown','click']) document.addEventListener(event,()=>{
  nextIdle=Date.now()+30000;
  resume();
},true);
document.addEventListener('visibilitychange',mix);
for (const input of panel.querySelectorAll('input[name]')) {
  input.value=settings[input.name];
  const update=()=>{input.nextElementSibling.textContent=input.value+'%';};
  update();
  input.oninput=()=>{settings[input.name]=Number(input.value);update();persist();};
  input.onchange=()=>{if(input.name==='effects') play('tile_match');};
}
for(const icon of icons) icon.onclick=()=>{
  panel.querySelector('p').textContent=document.querySelector('#game').hidden?'设置自动保存在本机':'调整声音时，游戏仍在计时';
  panel.showModal();
};
panel.querySelector('#mute').onclick=()=>{
  settings.muted=!settings.muted;
  persist();
  if(!settings.muted) resume();
};
mix();

const clicks={
  hint:'hint',shuffle:'shuffle',pause:'pause',resume:'resume',skip:'dialog_skip',
  advance:'dialog_next',deploy:'ui_confirm',equip:'ui_switch',nextChapter:'chapter_start',
  again:'ui_confirm',restart:'ui_open',account:'ui_open',mute:'ui_switch'
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b || b.disabled || b.matches('.tile,#activeSkill,#ultimateSkill,#voiceList button')) return;
  const name=clicks[b.id] || (b.closest('#options')?'dialog_choice':b.matches('.logButton')?'dialog_history':
    b.matches('.close,[value=cancel],[value=no]')?'ui_cancel':b.matches('[data-level],[data-id]')?'ui_switch':
    b.matches('.ranking,.soundButton')?'ui_open':b.matches('.primary')?'ui_confirm':'ui_click');
  play(name,.55);
},true);
document.addEventListener('pointerover',e=>{
  if(e.pointerType==='mouse' && e.target.matches('#roster button:enabled,#slots button:enabled,.levels button:enabled')) play('ui_hover',.16,180);
});

const mixer=panel.querySelector('#mixer'), gain=panel.querySelector('#gain');
for(const [id,person] of Object.entries(cast))mixer.add(new Option(person.name,id));
mixer.onchange=()=>{
  gain.value=settings.gains?.[mixer.value]??100;
  gain.nextElementSibling.textContent=gain.value+'%';
};
mixer.onchange();
gain.oninput=()=>{
  (settings.gains??={})[mixer.value]=Number(gain.value);
  mixer.onchange();
  persist();
};
gain.onchange=()=>voice(mixer.value,'touch',true);
const subtitles=panel.querySelector('#subtitles');
function syncSubtitle(){
  subtitles.textContent='语音字幕 · '+(settings.subtitles===false?'关':'开');
  if(settings.subtitles===false)caption.hidden=true;
}
subtitles.onclick=()=>{settings.subtitles=settings.subtitles===false;syncSubtitle();persist();};
syncSubtitle();
