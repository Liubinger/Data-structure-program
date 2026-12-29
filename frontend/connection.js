import { api, session } from './api.js';

const $ = selector => document.querySelector(selector);

// 两个联网界面共用同一恢复策略。自动恢复只读，创建新局必须由玩家主动发起。
export function connection({ show, display, expired, toast, getGame }) {
  function recovery(error) {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close('no');
    $('#recovery h2').textContent = error ? '暂时无法同步游戏' : '没有进行中的对局';
    $('#recoveryMessage').textContent = error
      ? error.message : '本次登录仍然有效。可以开始新的一局，或退出后更换昵称。';
    $('#retry').hidden = !error;
    $('#newGame').hidden = !!error;
    show('recovery');
  }

  async function resume() {
    const state = await api.resume();
    if (state) display(state);
    else recovery();
  }

  async function recover(error) {
    if (error.status === 401 && !session()) return expired();
    if (!session()) {
      $('#loginError').textContent = error.message;
      return;
    }
    const game = getGame();
    try {
      if (error.code === 'NO_API') return recovery(error);
      if (error.code === 'ACTIVE_GAME_EXISTS' || error.status === 404) {
        const { state } = await api.active();
        if (!state) return recovery();
        display(state);
      } else if (game?.status === 'playing') {
        display((await api.get(game.game_id)).state);
      } else {
        return recovery(error);
      }
      toast(error.message);
    } catch (syncError) {
      if (syncError.status === 401) return expired();
      recovery(syncError);
    }
  }

  return { resume, recover };
}
