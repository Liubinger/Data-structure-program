import { api, session } from './api.js';

const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
const durations = { easy: 180, normal: 240 };
const fruits = [
  null, ['apple', '苹果'], ['lemon', '柠檬'], ['grape', '葡萄'], ['watermelon', '西瓜'],
  ['strawberry', '草莓'], ['orange', '橙子'], ['pear', '梨'], ['blueberry', '蓝莓'],
  ['cherry', '樱桃'], ['peach', '桃子'], ['banana', '香蕉'], ['pineapple', '菠萝'],
  ['kiwi', '猕猴桃'], ['mango', '芒果'], ['tomato', '樱桃番茄'], ['avocado', '牛油果']
];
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
  for (const section of all('main > section')) section.hidden = section.id !== id;
}

function choose(container, level) {
  for (const button of container.querySelectorAll('[data-level]')) {
    button.setAttribute('aria-pressed', button.dataset.level === level);
  }
}

function loginScreen() {

  game = null;
  paused = false;
  clearSelection();
  menu(false);
  board.replaceChildren();
  $('#name').textContent = '';
  $('#nickname').value = '';
  choose($('#login'), difficulty);
  show('login');
}

function time(seconds) {
  const two = n => String(n).padStart(2, '0');
  return two(Math.floor(seconds / 60)) + ':' + two(seconds % 60);
}

function controls() {
  $('main').setAttribute('aria-busy', busy);
  for (const button of all('main button, main input')) button.disabled = busy;
  if (game?.status !== 'playing') return;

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
  const cells = document.createDocumentFragment();
  board.style.setProperty('--size', n);
  $('#playfield').dataset.level = game.difficulty;
  game.board.forEach((row, r) => row.forEach((id, c) => {
    if (!id) {
      cells.append(document.createElement('span'));
      return;
    }
    const [file, label] = fruits[id];

    const button = document.createElement('button');
    button.className = 'tile ' + file;
    button.setAttribute('aria-label', '第' + (r + 1) + '行第' + (c + 1) + '列 ' + label);
    button.setAttribute('aria-pressed', 'false');
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.src = './assets/fruits/' + file + '.svg';
    button.append(image);
    button.addEventListener('click', () => select({ row: r, col: c }, button));
    cells.append(button);
  }));
  board.replaceChildren(cells);
}

function display(state, receivedAt = Date.now()) {
  if (game?.game_id !== state.game_id) paused = false;

  game = state;

  difficulty = state.difficulty;
  clearSelection();
  if (state.status !== 'playing') {
    paused = false;

    confirmBox.close('no');
    ranks.close();
    const won = state.status === 'won';
    $('#outcome').src = './assets/fruits/' + (won ? 'pineapple' : 'lemon') + '.svg';
    $('#verdict').textContent = won ? '恭喜通关！' : (state.remaining_seconds ? '本局已结束' : '时间到啦');
    $('#summary').textContent = (difficulty === 'easy' ? '简单' : '普通') + ' · ' + session().nickname;
    $('#points').textContent = state.score;
    $('#elapsed').textContent = time(state.elapsed ?? (durations[difficulty] - state.remaining_seconds));

    show('result');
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
  renderBoard();
  show('game');
}

async function start(level) {
  if (game?.status === 'playing') {
    const { state } = await api.abandon(game);
    game = state;
  }
  difficulty = level;
  display((await api.create(level)).state);
}

async function restore() {
  if (!session()) return loginScreen();
  const { state } = await api.active();
  if (state) display(state);
  else await start(difficulty);
}

function expired() {
  confirmBox.close('no');
  ranks.close();
  loginScreen();
  toast('会话已过期，请重新输入昵称');
}

async function recover(error) {
  if (error.status === 401) return expired();

  toast(error.message);
  if (!session()) return;
  try {
    if ((error.status === 404 && game?.status === 'playing') || error.code === 'ACTIVE_GAME_EXISTS') {
      game = null;
      await restore();
    } else if (game?.status === 'playing') {
      // 写入可能已生效，尤其是版本冲突或网络中断后。只读取，不重放。
      display((await api.get(game.game_id)).state);
    } else {
      show('recovery');
    }
  } catch (syncError) {
    if (syncError.status === 401) return expired();
    toast(syncError.message);
    show('recovery');
  }
}

// 锁覆盖请求、旧棋盘动画和错误恢复，防止下一次操作带上旧 revision。
async function run(operation) {
  if (busy) return;
  notice.hidden = true;
  busy = true;
  controls();
  try {
    await operation();
  } catch (error) {
    await recover(error);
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

  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 120 : 360;
  await new Promise(resolve => setTimeout(resolve, duration));
  for (const stroke of line.children) stroke.removeAttribute('points');
}

function select(point, button) {
  if (busy || paused) return;
  notice.hidden = true;
  if (button === selected?.button) { return clearSelection(); }

  button.setAttribute('aria-pressed', 'true');
  button.classList.add('selected');
  if (!selected) {
    selected = { point, button };
    return;
  }
  run(async () => {
    const result = await api.match(game, selected.point, point);

    const receivedAt = Date.now();
    if (result.matched) {
      await animateMatch(result.path);

      if (result.reshuffled) toast('暂无可消除的组合，已自动重排');
    } else if (result.state.status === 'playing') {
      toast('这两个水果不能相连');
    }
    display(result.state, receivedAt);

  });
}

$('#entry').onsubmit = event => {
  event.preventDefault();
  const nickname = $('#nickname').value.trim();
  if (!nickname || [...nickname].length > 20 || /\p{Cc}/u.test(nickname)) {
    toast('昵称需为 1–20 个可显示字符');
    return;
  }
  run(async () => {
    await api.login(nickname);
    await start(difficulty);
  });
};

$('#hint').onclick = () => run(async () => {
  const { pair, state } = await api.hint(game);
  display(state);
  for (const point of pair) cellAt(point).classList.add('hinted');
});

$('#shuffle').onclick = () => run(async () => {
  display((await api.shuffle(game)).state);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    board.animate([{ opacity: 0.4 }, { opacity: 1 }], 260);
  }
  toast('已重新排列水果');
});

$('#pause').onclick = () => {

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
$('#again').onclick = () => run(() => start(difficulty));
$('#retry').onclick = () => run(restore);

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
  const body = $('tbody');
  body.replaceChildren();
  $('#empty').textContent = '加载中…';
  if (!ranks.open) ranks.showModal();
  $('.list').scrollTop = 0;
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
    if (error.status === 401) return expired();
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
function updateClock() {
  if (game?.status !== 'playing' || $('#game').hidden) return;
  const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  $('#time').textContent = time(seconds);

  $('#time').classList.toggle('urgent', seconds <= 15);
  if (!seconds && !busy) run(async () => display((await api.get(game.game_id)).state));
}
setInterval(updateClock, 250);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && game?.status === 'playing' && !$('#game').hidden) {
    run(async () => display((await api.get(game.game_id)).state));
  }
});

run(restore);
