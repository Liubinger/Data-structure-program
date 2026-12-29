import { tilePalette } from './api.js';
import { lite } from './presentation.js';
import { routes, finales, finaleFor } from './routes.js';
import { play, voice, stopVoice, speaking } from './sound.js';
import { cast, chapters, tiles, greetings, exchanges } from './chapters.js';
import { party } from './party.js';
import { developer, demo, readSessionRecord } from './mode.js';
import { profile, save as store, loadSlot, award, trackPair, love, answer as rewardChoice, team, resetParty } from './skills.js';

const $ = selector => document.querySelector(selector);
const cinema = $('#cinema');
const history = $('#history');
const storageKey = developer ? 'link.devStory' : demo
  ? 'link.demoStory' : 'link.story';
const empty = () => ({ index: 0, choices: [], history: [], finished: null });
let progress = readSessionRecord(storageKey);
if (!Number.isInteger(progress?.index) || !chapters[progress.index] ||
    !Array.isArray(progress.choices) || !Array.isArray(progress.history)) progress = empty();
let phase = 'idle';
let lines = [];
let cursor = 0;
let timer;
let reading = 'click';
let resolveScene;
let gameId;
let lastMatch = 0;
let streak = 0;
let warned = false;
let types = [];

const chapter = () => chapters[progress.index];
const episode = () => 'CHAPTER　0' + (progress.index + 1);
const save = () => {
  sessionStorage.setItem(storageKey, JSON.stringify(progress));
  if(!progress.special) profile.checkpoint = { index:progress.index, choices:[...progress.choices] };
  store();
};

function remember(name, text) {
  progress.history.push({ name, text });
  progress.history = progress.history.slice(-150);
  save();
}

function showHistory() {
  const list = $('#transcript');
  list.replaceChildren();
  $('#historyTitle').textContent = phase === 'playing' ? '对话回看 · 计时继续' : '对话回看';
  for (const entry of progress.history) {
    const name = document.createElement('b');
    const line = document.createElement('p');
    name.textContent = entry.name;
    line.textContent = entry.text;
    list.append(name, line);
  }
  clearTimeout(timer);
  history.showModal();
  list.scrollTop = list.scrollHeight;
}

function portrait(element, key, expression, compact = false) {
  const actor = cast[key];
  const head = actor.expressions[expression] || actor.avatar;
  const full = actor.expressions[expression + 'Portrait'] ||
    (profile.costumes?.[key] && ['anon','tomori'].includes(key)?'./assets/cast/'+key+'-alt-full.png':actor.portrait);
  element.src = compact ? head : full;
  element.dataset.emotion=expression||'normal';
  element.alt = actor.name;
}

function readingMode(value) {
  if (value === 'fast') stopVoice();
  reading = value;
  $('#autoRead').setAttribute('aria-pressed', value === 'auto');
  $('#fastRead').setAttribute('aria-pressed', value === 'fast');
  schedule();
}

// typing → waiting → 下一句 / choosing → 回应。回看期间暂停推进，选项不会被快进选中。
function schedule() {
  clearTimeout(timer);
  if (history.open || cinema.hidden) return;
  if (phase === 'typing') {
    const target = $('#speech');
    const text = lines[cursor][1];
    if (reading === 'fast' || lite()) {
      target.textContent = text;
    }
    if (target.textContent.length < text.length) {
      timer = setTimeout(() => {
        if (target.textContent.length%3===0) play('dialog_type',.09,115);
        target.textContent = text.slice(0, target.textContent.length + 1);
        schedule();
      }, 42);
      return;
    }
    phase = 'waiting';
  }
  if (phase === 'waiting' && reading !== 'click') {
    // 自动阅读等本句播完，手动继续与快进不受限制。
    const waitUntil = Date.now()+15000;
    const proceed = () => {
      if (reading==='auto' && speaking() && Date.now()<waitUntil) timer=setTimeout(proceed,120);
      else advance();
    };
    timer = setTimeout(proceed, reading === 'fast' ? 300 : 1300 + lines[cursor][1].length * 38);
  }
}

function speak() {
  phase = 'typing';
  const [key, text, expression] = lines[cursor];
  // 结尾第一句沿用本局的胜利语音。
  if (cinema.dataset.kind!=='boss' && reading !== 'fast' && !(cinema.dataset.kind==='ending' && cursor===0)) {
    voice(key,'line:'+text,true);
  }
  const { lead, partner } = chapter();
  if (cinema.dataset.kind === 'bond') {
    $('#speaker').textContent = teamPreview.name;
    $('#speech').textContent = '';
    remember(teamPreview.name, text);
    schedule();
    return;
  }
  // 只有头像的角色同场时，两侧都取近景，避免一边是半身、一边悬空。
  const exchange=exchanges.find(rows=>rows.slice(1).some(([id,t])=>id===key && t===text));
  const solo=['personal','prologue'].includes(cinema.dataset.kind);
  const pair = solo?[key]:exchange?[...exchange[0]]:[lead, partner];
  if (!pair.includes(key)) pair[0] = key;
  const compact = pair.some(id => cast[id].portrait === cast[id].avatar);
  $('.duo').classList.toggle('close-up', compact);
  $('.duo').children[1].hidden=solo;
  pair.forEach((person, i) => {
    const photo = $('.duo').children[i];
    photo.classList.toggle('speaking', key === person);
    portrait(photo.querySelector('img'), person, key === person ? expression : null, compact);
  });
  $('#speaker').textContent = cast[key].name;
  $('#speech').textContent = '';
  remember(cast[key].name, text);
  schedule();
}

function choose() {
  phase = 'choosing';
  readingMode('click');
  const panel = $('#options');
  panel.replaceChildren();
  panel.hidden = false;
  $('#speech').textContent = lines[cursor][1];
  const personal=cinema.dataset.kind==='personal';
  const id=team()[0].id;
  const route=routes[id];
  const choices=personal?[2,4].map(n=>[route[n],id,route[n+1],'excited']):chapter().choices;
  for (const [i, [answer, ...reply]] of choices.entries()) {
    const button = document.createElement('button');
    button.textContent = answer;
    button.onclick = () => {
      if (phase !== 'choosing') return;
      const book=profile.collection??={};
      lines=[reply];
      rewardChoice(reply[0]);
      if(personal){
        profile.run.routeAnswered=true;
        book[id]=(book[id]||0)|(1<<i);
        if(book[id]===3 && love(id)>=3)lines.push([id,route[6],'excited']);
        $('#epilogue').textContent=cast[id].name+'　'+reply[1];
      }else{
        progress.choices[progress.index] = i;
        profile.album ??= {};
        profile.album[progress.index] = i;
        if(progress.index===chapters.length-1){
          award('finale');
          const n=finaleFor(progress.choices);
          book.endings=(book.endings||0)|(1<<n);
          const [title,person,text]=finales[n];
          lines.push([person,text,'excited']);
          $('#sceneName').textContent='终章 · '+title;
          $('#epilogue').textContent=title+'　'+text;
        }
      }
      save();
      play('affection_up',.5);
      party.results();
      remember('我', answer);
      panel.hidden = true;

      cursor = 0;
      speak();
      $('#advance').focus({ preventScroll: true });
    };
    panel.append(button);
  }
  panel.firstChild.focus({ preventScroll: true });
}

function finishScene() {
  clearTimeout(timer);
  if (phase === 'choosing') return;
  if(cinema.dataset.kind==='personal' && !profile.run.routeAnswered)return choose();
  if (cinema.dataset.kind === 'ending' && progress.choices[progress.index] == null) {
    if (cursor !== lines.length - 1) {
      cursor = lines.length - 1;
      speak();
      clearTimeout(timer);
    }
    choose();
    return;
  }
  phase = 'idle';
  cinema.hidden = true;
  stopVoice();
  $('main').hidden = cinema.dataset.kind === 'bond';
  resolveScene();
}

function advance() {
  if (phase === 'typing') {
    $('#speech').textContent = lines[cursor][1];
    schedule();
  } else if (phase === 'waiting') {
    if (cursor === lines.length - 1) finishScene();
    else {
      cursor++;
      speak();
    }
  }
}

function scene(kind, script) {
  return new Promise(resolve => {
    resolveScene = resolve;
    lines = script;
    cursor = 0;
    $('#sceneNumber').textContent = ['personal','prologue'].includes(kind)?'角色挑战':episode();
    $('#sceneName').textContent = kind==='boss'?'首领战 · '+chapter().title:['personal','prologue'].includes(kind)?routes[script[0][0]][0]:chapter().title;
    $('main').hidden = true;
    play(kind==='bond'?'story_unlock':'dialog_open',.5);
    cinema.dataset.kind = kind;
    cinema.hidden = false;
    phase = 'idle';
    readingMode('click');
    speak();
    $('#advance').focus({ preventScroll: true });
  });
}

let teamPreview;
async function bond(c) {
  teamPreview = c;
  $('#prep').hidden = true;
  const [photo, other] = $('.duo').children;
  other.hidden = true;
  photo.classList.add('speaking');
  photo.querySelector('img').src = c.illustration;
  photo.querySelector('img').alt = c.name;
  $('.duo').classList.toggle('close-up', c.avatar === c.illustration);
  const done = scene('bond', c.dialogue.slice(1).map(line => [c.id, line]));
  $('#sceneNumber').textContent = 'SIDE STORY';
  $('#sceneName').textContent = c.dialogue[0];
  await done;
  other.hidden = false;
  $('#prep').hidden = false;
}

function react(event) {
  const [actor] = team();
  const text = cast[actor.id]?.lines[event] || ({
    start: '一起把照片收好吧。', pair: '找到啦。', combo: '再来一对！',
    rush: '整页都要收齐了！', low: '看看时间，我们得快一点了。'
  })[event];
  const alternate=profile.costumes?.[actor.id] && ['tomori','anon'].includes(actor.id);
  $('#partnerPhoto').src = event==='rush' && actor.skillImage?actor.skillImage:alternate?'./assets/cast/'+actor.id+'-alt-full.png':actor.illustration;
  $('#partnerPhoto').alt = actor.name;
  $('#partnerName').textContent = actor.name;
  $('#reaction').textContent = text;
  if (event !== 'pair') remember(actor.name, text);
  $('#talkPartner').dataset.reaction=event;
}

function boardState(state) {
  const values = state.board.flat().filter(Boolean);
  if (gameId !== state.game_id) {
    gameId = state.game_id;
    $('#chain').hidden=true;
    streak = lastMatch = 0;
    warned = false;
    types = progress.boardId === gameId && Array.isArray(progress.types)
      ? progress.types : [...new Set(values)].sort((a, b) => a - b);
    progress.boardId = gameId;
    progress.types = types;
    $('#episode').textContent = episode();
    $('#episodeName').textContent = chapter().title;
    if(state.challenge?.label) $('#episodeName').textContent=state.challenge.label;
    react('start');
  }
  const total=state.challenge?.pairs??state.board.length**2/2;
  const cleared=total-values.length/2;
  $('#target').textContent=cleared+'/'+total+' 对';
  $('#cleared').max=total;
  $('#cleared').value=cleared;
  $('#current').textContent = state.score;
  $('#pairs').textContent = values.length / 2;
  $('#leftPairs').textContent = values.length / 2 + ' 对';
  const targets = $('#targets');
  targets.replaceChildren();
  const imageIndex = tilePalette(state);
  for (const type of types) {
    const item = document.createElement('span');
    const image = new Image();
    const tile = art(imageIndex(type));
    if (!tile) continue;
    image.src = tile.src;
    image.alt = tile.name;
    const count = values.filter(id => id === type).length / 2;
    item.classList.toggle('complete', !count);
    item.append(image, count ? '×' + count : '✓');
    targets.append(item);
  }
}

function art(id) {
  return tiles[(id - 1) % tiles.length];
}

function end(state) {
  const won = state.status === 'won';
  const lead = team()[0].id;
  const actor = cast[lead];
  const text = actor.lines[won ? 'won' : 'lost'];
  $('#epilogue').textContent = actor.name + '　' + text;
  portrait($('#outcome'), lead, won ? 'excited' : 'thoughtful', true);
  $('#nextChapter').hidden = true;
  progress.finished = state.game_id;
  save();
  history.close();
  if(state.challenge && state.challenge.kind!=='story'){
    phase='result';
    if(won && state.challenge.kind==='solo'){
      const route=routes[lead];
      $('#epilogue').textContent=actor.name+'　'+route[0];
      if(!profile.run.routeAnswered)scene('personal',[[lead,route[1],'excited']]).then(()=>{phase='result';});
    }
    if(won && state.challenge.kind==='endless'){
      $('#nextChapter').hidden=false;
      $('#nextChapter').textContent='继续挑战 · 第 '+(state.challenge.round+1)+' 轮';
    }
    return;
  }
  if (!won) {
    phase = 'result';
    if (progress.history.at(-1)?.text !== text) remember(actor.name, text);
    return;
  }
  const unlock = () => {
    phase = 'result';
    if (cinema.dataset.kind === 'ending') play('ui_reward',.55);
    $('#nextChapter').hidden = false;
    $('#nextChapter').textContent = progress.index === chapters.length - 1 ? '从第一章重读' : '进入下一章';
  };
  if (progress.choices[progress.index] != null) unlock();
  else scene('ending', [[lead, text, 'excited'], ...chapter().end]).then(unlock);
}

$('#advance').onclick = advance;
$('.duo').onclick = advance;
$('#autoRead').onclick = () => readingMode(reading === 'auto' ? 'click' : 'auto');
$('#fastRead').onclick = () => readingMode(reading === 'fast' ? 'click' : 'fast');
$('#skip').onclick = finishScene;
for (const button of document.querySelectorAll('.logButton')) button.onclick = showHistory;
$('#history .close').onclick = () => history.close();
history.onclose = schedule;

export const story = {
  sync(state) {
    if (chapters[state.chapter]) progress.index = state.chapter;
    if (demo && state.tactics) profile.team = [...state.tactics.ids];
  },
  go(index) { if(chapters[index]) progress.index=index; },
  get index() { return progress.index; },
  load(slot) {
    const point = loadSlot(slot);
    if (point && chapters[point.index] && Array.isArray(point.choices)) {
      progress = { ...empty(), ...point };
      if (progress.choices[progress.index] != null && progress.index < chapters.length - 1) progress.index++;
    }
  },
  reset() {
    stopVoice();
    resetParty();
    progress = empty();
    gameId = null;
    history.close();
    sessionStorage.removeItem(storageKey);
  },
  get finished() { return (progress.finished || progress.boardId); },
  get level() { return progress.level; },
  get preparing() { return progress.preparing; },
  art,
  next() {
    if (progress.index === chapters.length - 1) progress = empty();
    else progress.index++;
  },
  async before(level, challenge) {
    if (developer) {
      const select = $('#devChapter');
      select.replaceChildren(...chapters.map((c,i)=>new Option('第 '+(i+1)+' 章 · '+c.title, i)));
      select.value = String(progress.index);
      select.onchange = () => {
        const index = Number(select.value);
        if (!chapters[index]) return;
        progress.index = index;
        $('#stage').textContent = episode() + '　/　' + chapter().title;
        save();
      };
    }
    progress.finished = null;
    progress.boardId = null;
    progress.level = level;
    progress.preparing=challenge;
    progress.special=!!challenge && challenge.kind!=='story';
    save();
    const preparing=party.prepare(episode(),chapter().title,level,bond);
    if(challenge){
      $('#stageGoal').textContent=challenge.label;
      if(challenge.kind==='boss')$('#stage').textContent='首领战 · '+chapter().title;
    }
    $('.deploy span').textContent= !demo ? '限时内清空棋盘即可通关' : challenge?.interval?'选中保留原位 · 每 5 连击延后重排 3 秒':'手动连消可加速充能';
    if(!developer) $('#debugOpen').hidden=true;
    await preparing;
    $('main').hidden=false;
    if(challenge && challenge.kind!=='story') {
      if(challenge.kind==='boss'){
        const {lead,partner}=chapter();
        await scene('boss',[[lead,'这次我来出题。被冰晶锁住的照片，得先从旁边打开。'],
          [partner,'雾一起就别急着点。跟着拍子，等照片重新露出来。']]);
      }
      if(challenge.kind==='solo') {
        const hero=team()[0];
        await scene('prologue',[[hero.id,greetings[hero.id]],[hero.id,hero.dialogue[1]]]);
      }
      return;
    }
    progress.choices.length = progress.index;
    save();
    const { lead, intro, branches } = chapter();
    const previous = progress.choices[progress.index - 1];
    const script = branches && previous != null ? [[lead, branches[previous]], ...intro] : [...intro];
    const ids = profile.team;
    for(const [pair,...dialogue] of exchanges){
      if(pair.every(id=>ids.includes(id))) script.unshift(...dialogue);
    }
    const extras = [];
    if (ids.includes('anon') && ids.includes('anon_doll')) award('twins');
    if (team().every(c=>['anon','tomori','rana','soyo','taki'].includes(c.id)) && award('band')) {
      extras.push([ids[0],'今天排练室空着。拍完照片，再合一遍副歌吧。']);
    }
    if (love(ids[0]) >= 10) extras.push([ids[0],greetings[ids[0]]]);
    await scene('intro', [...extras,...script]);
  },
  display(state) {
    if (state.status !== 'playing') return end(state);
    phase = 'playing';
    boardState(state);
  },
  clock(seconds, total, formatted) {
    if (phase !== 'playing') return;
    $('#watch').textContent = formatted;
    $('#watch').classList.toggle('urgent', seconds <= 15);
    $('#sand').value = seconds / total;
    if (!warned && seconds <= 25) {
      warned = true;
      react('low');
    }
  },
  match(success, combo, confirmed) {
    const now = performance.now();
    streak = confirmed ?? (success ? ((combo ?? (now - lastMatch < 4500)) ? streak + 1 : 1) : 0);
    if(!success)$('#chain').hidden=true;
    lastMatch = now;
    trackPair(success, streak);
    if(streak===3 || (streak && streak%5===0)){
      const chain=$('#chain');
      chain.hidden=false;
      chain.textContent=streak+' COMBO';
      chain.dataset.strong=streak>=10;
      clearTimeout(chain.timer);
      chain.timer=setTimeout(()=>chain.hidden=true,950);
    }
    if (!profile.run.training && !success && profile.run.misses === 3 && profile.team.includes('sakiko') && award('debug')) {
      $('#reaction').textContent = '丰川祥子 · 沿着棋盘的边缘绕过去试试看。';
      voice('sakiko','line:沿着棋盘的边缘绕过去试试看。',true);
    }
    if (success) react(streak >= 4 ? 'rush' : streak >= 2 ? 'combo' : 'pair');
  },
  sparks(cell) {
    if (lite()) return;
    const field = $('#playfield');
    const rect = cell.getBoundingClientRect();
    const bounds = field.getBoundingClientRect();
    for (let i = 0; i < 6; i++) {
      const dot = document.createElement('i');
      dot.className = 'spark';
      dot.style.left = rect.left - bounds.left + rect.width / 2 + 'px';
      dot.style.top = rect.top - bounds.top + rect.height / 2 + 'px';
      field.append(dot);
      const angle = i * Math.PI / 3 + .4;
      const distance = rect.width * .55;
      const fly = dot.animate([
        { transform: 'rotate(45deg)', opacity: 1 },
        { transform: 'translate(' + Math.cos(angle) * distance + 'px,' +
          Math.sin(angle) * distance + 'px) rotate(90deg) scale(.2)', opacity: 0 }
      ], { duration: 420, easing: 'ease-out' });
      fly.onfinish = () => dot.remove();
    }
  }
};
