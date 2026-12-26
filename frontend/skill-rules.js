export const cost = (skill, run) => skill.energyCost - (run.upgraded ? 5 : 0);
export const meter = skill => skill.skillType === 'active' ? 'energy' : 'ultimate';
export function reason(skill, run, now = Date.now()) {
  if (!run?.ids) return '仅限战术局';
  if (run[skill.skillType + 'Count'] >= skill.effect.limit) return '已用完';
  const sec = Math.ceil((run.cool[skill.skillType] - now) / 1000);
  if (sec > 0) return sec + ' 秒冷却';
  if (['free','double'].includes(skill.effect.kind) && run.free && now < run.freeUntil) return '免费待用';
  if (skill.effect.kind === 'shield' && run.shields) return '守护中';
  if (skill.effect.kind === 'charge' && run.support &&
      Math.ceil((100-run.energy+cost(skill,run))*.6)<=cost(skill,run)) return '储能中';
  return run[meter(skill)] < cost(skill,run) ? '需' + cost(skill,run) : '';
}
