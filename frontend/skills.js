import { initBattle } from './mock-tactics.js';
import { currentId, oldIds, byId, roster, bondStory, upgrade } from './characters.js';

import { developer, environment, demo, readSessionRecord } from './mode.js';

const key = 'link.party.' + environment;
export const unlocked = c => !!c && (developer || c.wins <= profile.wins);
const fresh = () => ({ team: ['anon','tomori','taki'], affection: {}, wins: 0 });
export let profile = readProfile(readSessionRecord(key), developer) || fresh();
// 存档按设备槽位隔离。不持久化身份、棋盘、局内收益或倒计时。
export const badges = {
  first:'第一封信 · 首次通关', combo:'合拍 · 四连击', ultimate:'全力以赴 · 释放终极技',
  cast:'全员集合 · 解锁八人', finale:'散场之后 · 完成最后一章',
  twins:'双份爱音', band:'放学后的排练', laugh:'笑声收集家', debug:'第三次提示'
};
const slotKey = slot => key + '.album.1.' + slot;
function readProfile(value, allowLocked = false) {
  try {
    const data = migrate(value);
    if (data && Number.isSafeInteger(data.wins) && data.wins >= 0 && data.affection &&
        Array.isArray(data.team) && data.team.length === 3 && new Set(data.team).size === 3 &&
        data.team.every(id => Object.hasOwn(byId,id) && (allowLocked || byId[id].wins <= data.wins))) return data;
  } catch {}
  return null;
}
export function readSlot(slot) {
  try { return readProfile(JSON.parse(localStorage.getItem(slotKey(slot)))); }
  catch { return null; }
}
export function save() {
  sessionStorage.setItem(key, JSON.stringify(profile));
  const { slot, team, affection, wins, stats, awards, album, checkpoint, presets, records, host, costumes, collection, mailbox } = profile;
  if (developer || !slot) return;
  try {
    localStorage.setItem(slotKey(slot), JSON.stringify({ team, affection, wins, stats, awards, album, checkpoint, presets, records, host, costumes, collection, mailbox }));
  } catch {
    profile.slot = '';
    sessionStorage.setItem(key, JSON.stringify(profile));
    alert('本机存档写入失败，本次进度仅保留在当前标签页。');
  }
}
export function loadSlot(slot) {
  if (developer) slot = '';
  const stored = slot && readSlot(slot);
  profile = { ...fresh(), ...stored, slot };
  delete profile.run;
  save();
  return profile.checkpoint;
}
export function award(id) {
  profile.awards ??= {};
  if (profile.awards[id]) return false;
  profile.awards[id] = Date.now();
  profile.run?.rewards.push('成就 · ' + badges[id]);
  save();
  return true;
}
export function trackPair(matched, streak) {
  const run = profile.run;
  if (!run) return;
  run.best = Math.max(run.best || 0, streak);
  run.misses = matched ? 0 : (run.misses || 0) + 1;
  if (!run.training && streak >= 4) award('combo');
  save();
}
// 兼容本机存档和仍在进行的旧版会话。
function migrate(data) {
  if (!Array.isArray(data?.team)) return data;
  data.team = data.team.map(currentId);
  if (data.run?.ids) data.run.ids = data.run.ids.map(currentId);
  for (const map of [data.affection, data.stats, data.run?.gains]) {
    if (!map) continue;
    for (const [old,id] of Object.entries(oldIds)) {
      if (Object.hasOwn(map,old)) {
        map[id] ??= map[old];
        delete map[old];
      }
    }
  }
  return data;
}
sessionStorage.setItem(key, JSON.stringify(profile));
export function resetParty() {
  profile = fresh();
  sessionStorage.removeItem(key);
}
export const love = id => profile.affection[id] || byId[id].affection;
export const team = () => profile.team.map(id => byId[id]);
export function confirmTeam(ids) {
  if (ids.length !== 3 || new Set(ids).size !== 3 || !ids.every(id => unlocked(byId[id]))) return false;
  profile.team = [...ids];
  save();
  return true;
}
export function battle(state) {
  if (profile.run?.id !== state.game_id) {
    profile.run = { id: state.game_id, training:state.challenge?.kind==='training', energy: 0, ultimate: 0, manual: 0, last: 0,
      activeCount: 0, ultimateCount: 0, passive: 0, assist: 0, gains: {}, rewards: [] };
    save();
  }
  if (!demo && state.status==='playing' && state.board && !state.tactics && !profile.run.practice) {
    Object.assign(profile.run, initBattle(setup(),state.board.length), {practice:true});
  }
  if (profile.run.practice) {
    delete profile.run.practicePoints;
    profile.run.chorus=0;
  }
  if (state.tactics) {
    Object.assign(profile.run, state.tactics);
    if (state.challenge?.kind!=='training' && state.tactics.ultimateCount) award('ultimate');
  }
  save();
  return profile.run;
}
export const setup = () => ({ ids: [...profile.team], upgraded: love(profile.team[0]) >= upgrade });


function gain(id, amount) {
  const run = profile.run;
  const old = love(id);
  profile.affection[id] = old + amount;
  run.gains[id] = (run.gains[id] || 0) + amount;
  const c = byId[id];
  for (const [n,label] of [[10,'专属问候'],[15,'第二篇支线'],[20,'挚友称号']]) {
    if (old < n && love(id) >= n) run.rewards.push(c.name + ' · ' + label);
  }
  if (old < bondStory && love(id) >= bondStory) run.rewards.push('解锁「' + c.dialogue[0] + '」');
  if (old < upgrade && love(id) >= upgrade) run.rewards.push(c.name + ' 双技能消耗 −5');
}
export function settle(state) {
  const run = battle(state);
  if (run.settled) return;
  run.settled = true;
  if(['custom','training'].includes(state.challenge?.kind)) { save(); return; }
  const mail=profile.mailbox??={};
  mail.failures=state.status==='lost'?(mail.failures||0)+1:0;
  if(state.status==='won'){
    const id=profile.team[0];
    if(!mail[id]){
      mail[id]=1;
      run.rewards.push('收到 '+byId[id].name+' 的来信');
    }
  }
  profile.stats ??= {};
  for (const id of profile.team) {
    const s = profile.stats[id] ??= { games:0, wins:0, best:0 };
    s.games++;
    const i=profile.team.indexOf(id);
    s.casts=(s.casts||0)+[run.activeCount+run.ultimateCount,run.passive,run.assist][i];
    if (state.status === 'won') s.wins++;
    s.best = Math.max(s.best, run.best || 0);
  }
  if (state.status === 'won') {
    if(state.challenge) {
      const c=state.challenge;
      const key={story:state.chapter,daily:'day-'+c.day,endless:'endless',solo:'solo-'+profile.team[0],ice:'ice',mist:'mist',boss:'boss-'+state.chapter}[c.kind];
      profile.records ??= {};
      const rec=profile.records[key] ??= {stars:0,score:0,round:0};
      rec.stars=Math.max(rec.stars,state.stars);
      rec.score=Math.max(rec.score,state.score);
      rec.round=Math.max(rec.round,c.round);
    }
    if(state.report?.rank==='SSS') (profile.collection??={}).perfect=1;
    profile.wins++;
    award('first');
    if (roster.every(c=>c.wins <= profile.wins)) award('cast');
    profile.team.forEach(id => gain(id, 2));
    for (const c of roster) if (!developer && c.wins === profile.wins) run.rewards.push('新伙伴 · ' + c.name);
  }
  save();
}
export function answer(id) {
  if (!profile.run || profile.run.answered) return;
  profile.run.answered = true;
  gain(id, 1);
  save();
}
