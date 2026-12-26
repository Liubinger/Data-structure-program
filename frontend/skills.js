import { byId, roster, bondStory, upgrade } from './characters.js?v=team2';

const key = 'link.party.' + (new URLSearchParams(location.search).get('mock') === '1' ? 'demo' : 'live');
const fresh = () => ({ team: ['anon','tomori','taki'], affection: {}, wins: 0 });
export let profile = JSON.parse(sessionStorage.getItem(key)) || fresh();
export const save = () => sessionStorage.setItem(key, JSON.stringify(profile));
// 升级旧版角色 ID，不丢失好感和已结算记录。
profile.team = profile.team.map(id => ({ maid:'deepseek', plush:'anon_doll' })[id] || id);
for (const map of [profile.affection, profile.run?.gains]) {
  if (!map) continue;
  for (const [old,id] of [['maid','deepseek'],['plush','anon_doll']]) {
    if (old in map) { map[id] = map[old]; delete map[old]; }
  }
}
save();
export function resetParty() {
  profile = fresh();
  sessionStorage.removeItem(key);
}
export const love = id => profile.affection[id] || byId[id].affection;
export const team = () => profile.team.map(id => byId[id]);
export function confirmTeam(ids) {
  if (ids.length !== 3 || new Set(ids).size !== 3 || !ids.every(id => byId[id]?.wins <= profile.wins)) return false;
  profile.team = [...ids];
  save();
  return true;
}
export function battle(state) {
  if (profile.run?.id !== state.game_id) {
    profile.run = { id: state.game_id, energy: 0, ultimate: 0, manual: 0, last: 0,
      activeCount: 0, ultimateCount: 0, passive: 0, assist: 0, gains: {}, rewards: [] };
    save();
  }
  if (state.tactics) Object.assign(profile.run, state.tactics);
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
  if (old < bondStory && love(id) >= bondStory) run.rewards.push('解锁「' + c.dialogue[0] + '」');
  if (old < upgrade && love(id) >= upgrade) run.rewards.push(c.name + ' 双技能消耗 −5');
}
export function settle(state) {
  const run = battle(state);
  if (run.settled) return;
  run.settled = true;
  if (state.status === 'won') {
    profile.wins++;
    profile.team.forEach(id => gain(id, 2));
    for (const c of roster) if (c.wins === profile.wins) run.rewards.push('新伙伴 · ' + c.name);
  }
  save();
}
export function answer(id) {
  if (!profile.run || profile.run.answered) return;
  profile.run.answered = true;
  gain(id, 1);
  save();
}
