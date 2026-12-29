import { practiceCast, practiceMatch } from './mock-tactics.js';
import { meters, celebrate, showRating } from './encore.js';
import { slide, pat, lite } from './presentation.js';
import { play, onClock, onState, onPair, stopVoice, voice } from './sound.js';
import { demo, developer } from './mode.js';
import { showSlots } from './album.js';
import { recordRoute, resetRoute } from './lab.js';
import { connection } from './connection.js';
import { api, session, tilePalette } from './api.js';
import { story } from './story.js';
import { party } from './party.js';
import { award, save, profile, love, battle, setup, settle, team } from './skills.js';

import { reason } from './skill-rules.js';
const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
import { lobby, begin, debug, scene, selectedChapter, options, describe } from './lobby.js';
import { kinds, protectedCell } from './challenge.js';
const durations = { easy: 180, normal: 240, hard:225 };
let variant={kind:'story'};
const label={easy:'简单',normal:'普通',hard:'困难'};
const board = $('#board');
const ranks = $('#ranks');
const confirmBox = $('#confirm');
const notice = $('#notice');
let game = null;
let difficulty = 'easy';
let selected = null;
let paused = false;
let busy = false;
let deadline = 0;
let rankingRequest = 0;
let noticeTimer;

function toast(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 2600);
}

function show(id) {
  const host=id==='game'?$('.bubble'):document.body;
  if(notice.parentElement!==host)host.append(notice);
  const caption=$('#captionLine');
  if(id==='result')$('#epilogue').after(caption);
  else if(caption.parentElement!==document.body)document.body.append(caption);
  for (const section of all('main > section')) section.hidden = section.id !== id;
}

function choose(container, level) {
  if(container===$('#login') && demo){
    const r=describe(level,{kind:'story'});
    $('#tempo').textContent=r.seconds+' 秒限时　·　每 '+r.interval+' 秒随机重排';
  }
  for (const button of container.querySelectorAll('[data-level]')) {
    button.setAttribute('aria-pressed', button.dataset.level === level);
  }
}

let roundTimer;
function stopEndless(){
  clearInterval(roundTimer);
  $('#stopEndless').hidden=true;
}
$('#stopEndless').onclick=stopEndless;
function loginScreen() {
  stopEndless();
  story.reset();
  if (!developer) showSlots();
  resetRoute();
  game = null;
  paused = false;
  clearSelection();
  menu(false);
  board.replaceChildren();
  $('#name').textContent = '';
  $('#loginError').textContent = '';
  $('#nickname').value = developer ? '开发者' : '';
  $('#slot').disabled = false;
  choose($('#login'), difficulty);
  lobby();
  show(developer?'login':'home');
}

function time(seconds) {
  const two = n => String(n).padStart(2, '0');
  return two(Math.floor(seconds / 60)) + ':' + two(seconds % 60);
}

function controls() {
  $('main').setAttribute('aria-busy', busy);
  for (const button of all('main button:not(.iced), main input, main select')) button.disabled = busy;
  if (game?.status !== 'playing') return;
  party.controls(busy || paused);
  board.inert = busy || paused;
  $('#cover').hidden = !paused;
  $('#pause').disabled = busy || paused;
  $('#hint').disabled = busy || paused || game.hints_left === 0;
  $('#shuffle').disabled = busy || paused || game.shuffles_left === 0;
  $('#status').textContent = paused ? '已暂停' : '游戏中';
}

function clearSelection() {
  selected = null;
  for (const stroke of $('#line').children) stroke.removeAttribute('points');
  for (const cell of board.querySelectorAll('.selected, .hinted')) {
    cell.classList.remove('selected', 'hinted');
    cell.setAttribute('aria-pressed', 'false');
  }
}

function renderBoard() {
  const n = game.board.length;
  const imageIndex = tilePalette(game);
  const cells = document.createDocumentFragment();
  board.style.setProperty('--size', n);
  $('#playfield').dataset.level = game.difficulty;
  game.board.forEach((row, r) => row.forEach((id, c) => {
    if (!id) {
      cells.append(document.createElement('span'));
      return;
    }
    const tile = story.art(imageIndex(id));
    const button = document.createElement('button');
    button.className = 'tile avatar';
    if(game.ice?.includes(r*n+c)){
      button.classList.add('iced');
      button.disabled=true;
      button.title='先消除上下左右的头像';
    }
    if(game.mistUntil>Date.now() && game.mist?.includes(r*n+c))button.classList.add('foggy');
    if(protectedCell(game.lock,r,c))button.classList.add('locked');
    button.setAttribute('aria-label', '第' + (r + 1) + '行第' + (c + 1) + '列 ' + tile.name);
    button.setAttribute('aria-pressed', 'false');
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.src = tile.src;
    button.append(image);
    button.addEventListener('click', () => select({ row: r, col: c }, button));
    cells.append(button);
  }));
  board.replaceChildren(cells);
}

function display(state, receivedAt = Date.now()) {
  if (game?.game_id !== state.game_id) {
    resetRoute();
    paused = false;
  }
  story.sync(state);
  if(state.challenge) {
    variant=state.challenge;
    scene(state.chapter);
  }
  onState(game,state,team()[0].id);
  game = state;
  battle(state);
  difficulty = state.difficulty;
  clearSelection();
  if (state.status !== 'playing') {
    paused = false;
    $('#lab').close();
    $('#soundPanel').close();
    confirmBox.close('no');
    ranks.close();
    const won = state.status === 'won';
    $('#verdict').textContent = won ? '恭喜通关！' : (state.remaining_seconds ? '本局已结束' : '时间到啦');
    $('#summary').textContent = label[difficulty] + ' · ' + session().nickname;
    $('#points').textContent = state.score;
    $('#summary').textContent+=state.challenge?.kind==='training'?' · 训练成绩不入榜':'';
    $('#elapsed').textContent = time(state.elapsed ?? (durations[difficulty] - state.remaining_seconds));
    if (!won && state.tactics?.steps===0) $('#verdict').textContent = '步数用完了';
    $('#result .ranking').hidden=developer||!!(state.challenge && state.challenge.kind!=='story');
    showRating(state);
    if(state.challenge?.kind==='daily'){
      const best=profile.records?.['day-'+state.challenge.day]?.score||0;
      $('#summary').textContent='每日挑战 · '+state.challenge.day+' · '+(won&&state.score>best?
        (best?'刷新纪录 +'+(state.score-best):'首次通关'):best?'今日最佳 '+best+' 分':'再试一次');
    }
    $('#debugPanel').close();
    $('#challengeBoss').hidden=!demo||!won||state.challenge?.kind!=='story';
    show('result');
    celebrate(state);
    settle(state);
    party.results();
    story.display(state);
    stopEndless();
    if(won && state.challenge?.kind==='endless'){
      let left=6;
      const cancel=$('#stopEndless');
      cancel.hidden=false;
      cancel.textContent='停止自动挑战 · '+left+' s';
      roundTimer=setInterval(()=>{
        if(document.hidden || busy || $('#rating').open || document.querySelector('dialog[open]'))return;
        cancel.textContent='停止自动挑战 · '+(--left)+' s';
        if(!left) $('#nextChapter').click();
      },1000);
    }
    return;
  }

  deadline = receivedAt + state.remaining_seconds * 1000;
  $('#name').textContent = session().nickname;
  $('#time').textContent = time(state.remaining_seconds);
  $('#time').classList.toggle('urgent', state.remaining_seconds <= 15);
  $('#score').textContent = state.score;
  $('#hints').textContent = state.hints_left;
  $('#shuffles').textContent = state.shuffles_left;
  choose($('#game'), difficulty);
  $('#game .levels').hidden=['daily','custom','endless'].includes(state.challenge?.kind);
  $('#partnerPhoto').dataset.id=team()[0].id;
  renderBoard();
  $('#shiftTime').hidden=!state.nextShuffle;
  $('#playfield').classList.toggle('timed',!!state.nextShuffle);
  shiftReadout();
  show('game');
  story.display(state);
  $('#budget').textContent = state.tactics ? '剩余' : '待消';
  if (state.tactics) {
    $('#leftPairs').textContent = state.cheats?.steps?'∞ 步':state.tactics.steps + ' 步';
    if(state.challenge){
      const c=state.challenge;
      if(c.kind!=='story'){
        $('#episode').textContent=kinds[c.kind];
        $('#episodeName').textContent=({training:'不限时 · 不限步',boss:'第 '+(state.chapter+1)+' 章 · 冰雾合奏',ice:'相邻消除解冻',mist:'重排后短暂遮挡',endless:'第 '+c.round+' 轮',daily:c.day,solo:team()[0].name,custom:c.size+'×'+c.size})[c.kind];
      }

      $('#playfield').dataset.level=c.size>=10?'hard':c.size===8?'normal':'easy';
    }
    const path = state.tactics.forecast[0];
    if(path) {
      drawPath(path);
      for (const point of [path[0],path.at(-1)]) cellAt(point).classList.add('hinted');
    }
  }
  story.clock(state.remaining_seconds, state.challenge?.seconds||durations[difficulty],state.cheats?.time?'∞':time(state.remaining_seconds));
}

async function start(level,auto=false) {
  stopEndless();
  if (game?.status === 'playing') {
    const { state } = await api.abandon(game);
    game = state;
    clearSelection();
    board.replaceChildren();
  }
  difficulty = level;
  scene(story.index);
  if(!auto)await story.before(level,demo?{...variant,...describe(level,variant)}:null);
  scene(story.index);
  const result = demo
    ? await api.create(level, {...setup(),challenge:variant}, story.index)
    : await api.create(level);
  display(result.state);
}

async function restore() {
  if (!session()) return loginScreen();
  if (!demo) {
    if (story.level && !story.finished && !session().lastGame) {
      const {state} = await api.active();
      if (state) return display(state);
      return start(story.level);
    }
    return sync.resume();
  }
  const { state } = await api.active();
  if (state && !state.tactics) {
    loginScreen();
    toast('旧版对局已停止支持，请重新进入剧情。');
    return;
  }
  if (state) display(state);
  else if (story.finished) {
    try {
      display((await api.get(story.finished)).state);
    } catch (error) {
      if (error.status !== 404) throw error;
      game = null;
      await start(difficulty);
    }
  } else {
    game = null;
    if(demo && story.preparing)variant=story.preparing;
    await start(story.level || difficulty);
  }
}

function expired() {
  confirmBox.close('no');
  ranks.close();
  loginScreen();
  if (!developer) begin(undefined);
  toast('会话已过期，请重新输入昵称');
}

const sync = connection({ show, display, expired, toast, getGame: () => game });

// 锁覆盖请求、旧棋盘动画和错误恢复，防止下一次操作带上旧 revision。
async function run(operation) {
  if (busy) return;
  notice.hidden = true;
  busy = true;
  controls();
  try {
    await operation();
  } catch (error) {
    play('ui_error');
    await sync.recover(error);
  } finally {
    busy = false;
    controls();
  }
}

function cellAt({ row, col }) {
  return board.children[row * game.board.length + col];
}

function drawPath(path) {
  const n = game.board.length;
  const line = $('#line');
  // 中心点间距为一单位。外围坐标压到两侧留白内，避免移动端裁切。
  const center = v => v < 0 ? -0.09 : v >= n ? n + 0.09 : v + 0.5;
  line.setAttribute('viewBox', '0 0 ' + n + ' ' + n);
  const points = path.map(p => center(p.col) + ',' + center(p.row)).join(' ');
  for (const stroke of line.children) stroke.setAttribute('points', points);
}

async function animateMatch(path) {
  const line = $('#line');
  drawPath(path);
  cellAt(path[0]).classList.add('matched');
  cellAt(path.at(-1)).classList.add('matched');
  story.sparks(cellAt(path[0]));
  story.sparks(cellAt(path.at(-1)));
  const duration = lite() ? 120 : 360;
  await new Promise(resolve => setTimeout(resolve, duration));
  for (const stroke of line.children) stroke.removeAttribute('points');
}

function select(point, button) {
  if (busy || paused || button.disabled) return;
  button.classList.remove('foggy');
  notice.hidden = true;
  if (button === selected?.button) { play('tile_cancel',.55); return clearSelection(); }
  if (!selected) play('tile_select',.62);
  button.setAttribute('aria-pressed', 'true');
  button.classList.add('selected');
  if (!selected) {
    selected = { point, button };
    return;
  }
  run(async () => {
    const result = await api.match(game, selected.point, point);
    const t = demo ? result.state.tactics : profile.run;
    if (!demo && typeof result.matched==='boolean') {
      practiceMatch(t,game.board.length,result.matched);
      save();
    }
    onPair(result.matched,t?.combo,team()[0].id);
    story.match(result.matched,t?.combo,t?.chain);
    const receivedAt = Date.now();
    if (result.matched) {
      recordRoute(game.board, result.path, result.reshuffled);
      await animateMatch(result.path);
      if (result.reshuffled) play("board_recover");
      if (result.reshuffled) toast('暂无可消除的组合，已自动重排');
    } else if (result.state.status === 'playing') {
      toast('这两张照片不能相连');
    }
    display(result.state, receivedAt);
    if (t && !result.reshuffled && (!result.matched || t.note.includes('免费') || t.note.includes('拥抱'))) toast(t.note);
  });
}

async function castSkill(skill) {
  if (paused || game?.status !== 'playing' || reason(skill,profile.run)) return;
  clearSelection();
  const target = await party.target(skill,game.board.length);
  if (target === null) return display(game, deadline-game.remaining_seconds*1000);
  const animation = party.animate(skill);
  if (!demo) {
    await animation;
    if (Date.now() >= deadline) return syncBoard();
    const error = practiceCast(profile.run,skill.skillType,target);
    if (!error) {
      if(skill.skillType==='ultimate') award('ultimate');
      save();
    }
    return toast(error || profile.run.note);
  }
  let result, received;
  try {
    result = await api.tactics(game,skill.skillType,target);
    received = Date.now();
  } finally {
    await animation;
  }
  const before=game.board;
  display(result.state,received);
  if(game.status==='playing')await slide(board,before,game.board);
  toast(result.state.tactics.note);
}
$('#activeSkill').onclick = () => run(() => castSkill(team()[0].activeSkill));
$('#ultimateSkill').onclick = () => run(() => castSkill(team()[0].ultimateSkill));

$('#entry').onsubmit = event => {
  event.preventDefault();
  $('#loginError').textContent = '';
  const nickname = $('#nickname').value.trim();
  if (!nickname || [...nickname].length > 20 || /\p{Cc}/u.test(nickname)) {
    $('#loginError').textContent = '昵称需为 1–20 个可显示字符';
    return;
  }
  run(async () => {
    const slot = $('#slot').value;
    variant=demo?options():{kind:'story'};
    if(['daily','endless','custom'].includes(variant.kind)){
      difficulty=({4:'easy',6:'easy',8:'normal',10:'hard'})[describe(difficulty,variant).size];
    }
    if(variant.kind==='custom' && variant.pool.length<2)return toast('至少选择两名角色');

    await api.login(nickname);
    story.load(slot);
    if(variant.kind==='boss')story.go(variant.boss);
    if(selectedChapter!==undefined && variant.kind==='story') story.go(selectedChapter);
    await start(difficulty);
  });
};

$('#hint').onclick = () => run(async () => {
  const { pair, state } = await api.hint(game);
  display(state);
  for (const point of pair) cellAt(point).classList.add('hinted');
});

$('#shuffle').onclick = () => run(async () => {
  const before=game.board;
  display((await api.shuffle(game)).state);
  if(game.status==='playing')await slide(board,before,game.board);
  toast('已重新排列照片');
});

$('#talkPartner').onclick = () => {
  if (paused || busy || game?.status!=='playing') return;
  const id = team()[0].id;
  pat($('#partnerPhoto'),love(id));
  profile.run.taps = (profile.run.taps || 0) + 1;
  if(profile.run.taps===3){
    const text=team()[0].dialogue[love(id)>=10?2:1];
    $('#reaction').textContent=text;
    return voice(id,'line:'+text,true);
  }
  if (id === 'taffy') {
    if (profile.run.taps === 5) {
      award('laugh');
      $('#partnerPhoto').src = team()[0].skillImage;
      $('#reaction').textContent = '第五下啦……忍不住了，哈哈哈哈！';
      return voice(id,'laugh',true);
    }
  }
  const events = id==='taffy' ? ['touch','laugh','meow','confused','mock'] : ['touch'];
  voice(id,events[Math.floor(Math.random()*events.length)],true);
};
$('#pause').onclick = () => {
  stopVoice();
  clearSelection();
  paused = true;
  controls();
  $('#resume').focus();
};
$('#resume').onclick = () => run(async () => {
  const { state } = await api.get(game.game_id);
  paused = false;
  display(state);
});

function ask(question, action) {
  $('#question').textContent = question;
  confirmBox.returnValue = 'no';
  confirmBox.onclose = () => {
    if (confirmBox.returnValue === 'yes') run(action);
  };
  confirmBox.showModal();
}

$('#restart').onclick = () => ask('重新开始本局？', () => start(difficulty));
$('#challengeBoss').onclick=()=>run(()=>{
  variant={kind:'boss',boss:story.index};
  return start(difficulty);
});
$('#again').onclick = () => run(() => start(difficulty));
$('#nextChapter').onclick = () => run(() => {
  if(variant.kind==='endless'){
    variant={...variant,round:variant.round+1};
    const size=describe(difficulty,variant).size;
    return start(size===10?'hard':size===8?'normal':'easy',true);
  }
  story.next();
  return start(difficulty);
});
$('#retry').onclick = () => run(restore);
$('#newGame').onclick = () => run(() => {
  game = null;
  return start(difficulty);
});
for (const button of all('.changePlayer')) {
  button.onclick = () => run(async () => {
    await api.logout();
    loginScreen();
  });
}

function menu(open) {
  $('#logout').hidden = !open;
  $('#account').setAttribute('aria-expanded', open);
}
$('#account').onclick = () => menu($('#logout').hidden);
document.addEventListener('click', e => {
  if (!e.target.closest('#account')) menu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') menu(false);
});
$('#logout').onclick = () => ask('退出并更换昵称？', async () => {
  await api.logout();
  loginScreen();
});

async function ranking(level) {
  const request = ++rankingRequest;
  choose(ranks, level);
  const body = ranks.querySelector('tbody');
  body.replaceChildren();
  $('#empty').textContent = '加载中…';
  if (!ranks.open) ranks.showModal();
  ranks.querySelector('.list').scrollTop = 0;
  try {
    const { items } = await api.ranking(level);
    if (request !== rankingRequest) return;
    $('#empty').textContent = items.length ? '' : '暂无通关记录';
    for (const item of items) {
      const row = body.insertRow();
      for (const value of [item.rank, item.nickname, item.score, time(item.elapsed_seconds)]) {
        row.insertCell().textContent = value;
      }
    }
  } catch (error) {
    if (request === rankingRequest) $('#empty').textContent = error.message;
  }
}

for (const button of all('.ranking')) button.onclick = () => ranking(difficulty);
$('#ranks .close').onclick = () => ranks.close();
for (const button of all('button[data-level]')) {
  const level = button.dataset.level;
  button.onclick = () => {
    if (ranks.contains(button)) return ranking(level);
    if (level === difficulty) return;
    if ($('#login').contains(button)) {
      difficulty = level;
      choose($('#login'), difficulty);
    } else {
      ask('切换难度并重新开始？', () => start(level));
    }
  };
}

// 仅插值显示。后台标签页恢复或本地读数到零时向服务端确认胜负。
function shiftReadout(){
  meters(game);
  if(!game?.nextShuffle){board.classList.remove('warning');return;}
  const left=Math.max(0,(game.nextShuffle-Date.now())/1000);
  const frozen=Math.max(0,((game.freezeUntil||0)-Date.now())/1000);
  $('#shiftTime').textContent=(frozen?'冻结 '+frozen.toFixed(1):(game.lock?'保护 · ':'')+'重排 '+left.toFixed(1))+' s';
  $('#shiftTime').classList.toggle('soon',left<=.5);
  board.classList.toggle('warning',left<=.5);
}
async function syncBoard(){
  const old=game,point=selected?.point;
  const {state}=await api.get(game.game_id,point);
  display(state);
  if(state.status!=='playing')return;
  if(point && old.board[point.row][point.col]===state.board[point.row][point.col]){
    const button=cellAt(point);
    button.classList.add('selected');
    button.setAttribute('aria-pressed','true');
    selected={point,button};
  }
  if(old.shuffleCount!==state.shuffleCount){
    play('board_recover',.3);
    await slide(board,old.board,state.board);
  }
}
function updateClock() {
  if (game?.status !== 'playing' || $('#game').hidden) return;
  const seconds = game.cheats?.time ? game.remaining_seconds : Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  $('#time').textContent = game.cheats?.time?'∞':time(seconds);
  shiftReadout();
  if(seconds && game.nextShuffle && Date.now()>=game.nextShuffle && !busy && !paused) {
    return run(syncBoard);
  }
  if (!paused && !game.cheats?.time) onClock(seconds,game.tactics,team()[0].id);
  story.clock(seconds, game.challenge?.seconds||durations[difficulty], time(seconds));
  $('#time').classList.toggle('urgent', seconds <= 15);
  if (!seconds && $('#aim').open) $('#aim').close('cancel');
  if (!demo) party.refresh(busy || paused || !seconds);
  if (game.tactics) {
    if(game.cheats?.time)$('#watch').textContent='∞';
    party.refresh(busy || paused);
    if (seconds && !busy && !paused && game.tactics.pulses && Date.now()>=game.tactics.nextPulse) {
      return run(async () => {
        const {state} = await api.tactics(game,'pulse');
        display(state);
        toast(state.tactics.note);
      });
    }
  }
  if (!seconds && !busy) run(async () => display((await api.get(game.game_id)).state));
}
setInterval(updateClock, 100);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && game?.status === 'playing' && !$('#game').hidden) {
    run(syncBoard);
  }
});
const edition = demo ? 'Mock剧情版' : '后端+Mock剧情版';
$('#edition').textContent = edition;
document.title = '放学后的来信 · ' + edition;
if (demo) {
  $('#switchStory').href = './story.html';
  $('#switchStory').textContent = '后端+Mock剧情版';
} else {
  $('#tempo').textContent = '限时清空棋盘 · 成绩计入同难度排行榜';
  $('#rhythmBar').hidden = true;
}
$('.offlineDemo').hidden = demo;
$('#devSwitch').hidden = !demo;
if (developer) {
  $('#devSwitch').href = '?mock=1';
  $('#devSwitch').textContent = '返回普通模式';
  $('#devNotice').hidden = false;
  $('#slot').hidden = true;
  $('#devTools').hidden = false;
  for (const b of all('.ranking')) b.hidden = true;
  for (const b of all('.devJump')) {
    b.hidden = false;
    b.onclick = () => {
      if (game?.status === 'playing') ask('结束当前开发局，返回编队选关？', () => start(difficulty));
      else run(() => start(difficulty));
    };
  }
}
if(demo) for(const b of all('[data-level=hard]')) b.hidden=false;
$('#toHome').onclick=()=>run(async()=>{await api.logout();loginScreen();});
debug(()=>game,cmd=>run(async()=>display((await api.debug(game,cmd)).state)));
run(restore);

// 正常对局可恢复。仅在提交中、编队或未完成的剧情中提示刷新。
window.addEventListener('beforeunload',event=>{
  if(!$('#prep').hidden || !$('#cinema').hidden || (busy && game?.status==='playing')){
    event.preventDefault();
    event.returnValue=true;
  }
});
