import { play, voice, stopVoice, speaking } from './sound.js?v=voices2';
import { cast, chapters, tiles } from './chapters.js?v=team2';
import { party } from './party.js?v=voices2';
import { answer as rewardChoice, team, resetParty } from './skills.js?v=team2';

const $ = selector => document.querySelector(selector);
const cinema = $('#cinema');
const history = $('#history');
const storageKey = new URLSearchParams(location.search).get('mock') === '1'
  ? 'link.demoStory' : 'link.story';
const empty = () => ({ index: 0, choices: [], history: [], finished: null });
let progress = JSON.parse(sessionStorage.getItem(storageKey)) || empty();
let enabled = true;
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
const save = () => sessionStorage.setItem(storageKey, JSON.stringify(progress));

function mode(on) {
  enabled = on;
  document.body.classList.toggle('story', on);
  $('#novelMode').setAttribute('aria-pressed', on);
  $('#classicMode').setAttribute('aria-pressed', !on);
  $('#board').setAttribute('aria-label', on ? '角色棋盘' : '水果棋盘');
  document.title = on ? '放课后的来信 · Link Link' : 'Link Link · 水果连连看';
  $('link[rel=icon]').href = on ? cast.anon.avatar : './assets/fruits/cherry.svg';
}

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
  const full = actor.expressions[expression + 'Portrait'] || actor.portrait;
  element.src = compact ? head : full;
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
    if (reading === 'fast' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
  if (reading !== 'fast' && !(cinema.dataset.kind==='ending' && cursor===0)) {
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
  const pair = [lead, partner];
  if (!pair.includes(key)) pair[0] = key;
  const compact = pair.some(id => cast[id].portrait === cast[id].avatar);
  $('.duo').classList.toggle('close-up', compact);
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
  for (const [i, [answer, ...reply]] of chapter().choices.entries()) {
    const button = document.createElement('button');
    button.textContent = answer;
    button.onclick = () => {
      if (phase !== 'choosing') return;
      progress.choices[progress.index] = i;
      rewardChoice(reply[0]);
      play('affection_up',.5);
      party.results();
      remember('我', answer);
      panel.hidden = true;
      lines = [reply];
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
    $('#sceneNumber').textContent = episode();
    $('#sceneName').textContent = chapter().title;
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
  $('#partnerPhoto').src = actor.illustration;
  $('#partnerPhoto').alt = actor.name;
  $('#partnerName').textContent = actor.name;
  $('#reaction').textContent = text;
  if (event !== 'pair') remember(actor.name, text);
}

function boardState(state) {
  const values = state.board.flat().filter(Boolean);
  if (gameId !== state.game_id) {
    gameId = state.game_id;
    streak = lastMatch = 0;
    warned = false;
    types = progress.boardId === gameId ? progress.types : [...new Set(values)].sort((a, b) => a - b);
    progress.boardId = gameId;
    progress.types = types;
    $('#episode').textContent = episode();
    $('#episodeName').textContent = chapter().title;
    // 仅作关卡目标展示，每对 100 分。实际成绩和胜负始终读取 API。
    $('#target').textContent = state.board.length ** 2 / 2 * 100;
    react('start');
  }
  $('#current').textContent = state.score;
  $('#pairs').textContent = values.length / 2;
  $('#leftPairs').textContent = values.length / 2 + ' 对';
  const targets = $('#targets');
  targets.replaceChildren();
  for (const type of types) {
    const item = document.createElement('span');
    const image = new Image();
    const tile = art(type);
    image.src = tile.src;
    image.alt = tile.name;
    const count = values.filter(id => id === type).length / 2;
    item.classList.toggle('complete', !count);
    item.append(image, count ? '×' + count : '✓');
    targets.append(item);
  }
}

function art(id) {
  return enabled ? tiles[(id - 1) % tiles.length] : null;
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
$('#novelMode').onclick = () => mode(true);
$('#classicMode').onclick = () => mode(false);
for (const button of document.querySelectorAll('.logButton')) button.onclick = showHistory;
$('#history .close').onclick = () => history.close();
history.onclose = schedule;

export const story = {
  init(hasSession) {
    mode(!hasSession || !!sessionStorage.getItem(storageKey));
  },
  reset() {
    stopVoice();
    resetParty();
    progress = empty();
    gameId = null;
    history.close();
    sessionStorage.removeItem(storageKey);
  },
  get finished() { return enabled && (progress.finished || progress.boardId); },
  get level() { return enabled && progress.level; },
  get enabled() { return enabled; },
  art,
  next() {
    if (progress.index === chapters.length - 1) progress = empty();
    else progress.index++;
  },
  async before(level) {
    if (!enabled) return;
    const { lead, intro, branches } = chapter();
    const previous = progress.choices[progress.index - 1];
    progress.finished = null;
    progress.boardId = null;
    progress.level = level;
    progress.choices.length = progress.index;
    save();
    const script = branches && previous != null ? [[lead, branches[previous]], ...intro] : intro;
    await party.prepare(episode(), chapter().title, level, bond);
    await scene('intro', script);
  },
  display(state) {
    if (!enabled) return;
    if (state.status !== 'playing') return end(state);
    phase = 'playing';
    boardState(state);
  },
  clock(seconds, total, formatted) {
    if (!enabled || phase !== 'playing') return;
    $('#watch').textContent = formatted;
    $('#watch').classList.toggle('urgent', seconds <= 15);
    $('#sand').value = seconds / total;
    if (!warned && seconds <= 25) {
      warned = true;
      react('low');
    }
  },
  match(success, combo) {
    if (!enabled) return;
    const now = performance.now();
    streak = success ? ((combo ?? (now - lastMatch < 4500)) ? streak + 1 : 1) : 0;
    lastMatch = now;
    if (success) react(streak >= 4 ? 'rush' : streak >= 2 ? 'combo' : 'pair');
  },
  sparks(cell) {
    if (!enabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
