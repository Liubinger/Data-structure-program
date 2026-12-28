import { demo } from './mode.js';
import { lite, burst } from './presentation.js';
import { accent, voice } from './sound.js';
import { roster, roles, byId, bondStory, upgrade, links } from './characters.js';
import { save, unlocked, profile, love, confirmTeam, team } from './skills.js';

import { cost, meter, reason, practiceAllowed } from './skill-rules.js';
const $ = selector => document.querySelector(selector);
function describeSkill(skill) {
  if (demo || !skill.energyCost) return skill.description;
  if (!practiceAllowed(skill)) return '待后端接入 · '+skill.description;
  return skill.description.split('，冻结')[0];
}
function bonuses(ids) {
  return links(ids).filter(c=>demo || !['luck','flash'].includes(c.id)).map(c=>{
    const text = !demo && c.id==='beat' ? '连击窗口 +1.5 秒' : c.description;
    return c.name+' · '+text;
  }).join(' / ');
}
function stepSummary(run) {
  const steps=run.steps<0?'超出 '+(-run.steps)+' 步':'余 '+run.steps+' 步';
  return '步数目标 · '+steps;
}
function element(tag, text) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  return el;
}
function photo(c, full = false) {
  const img = new Image();
  img.src = full ? c.illustration : c.avatar;
  img.alt = '';
  return img;
}
function card(c, selected, click) {
  const button = element('button');
  button.setAttribute('aria-pressed', selected);
  button.dataset.id = c.id;
  button.onclick = click;
  return button;
}

function prepare(number, title, level, bond) {
  const draft = [...profile.team];
  let slot = 0, focus = draft[0];
  $('main').hidden = true;
  $('#prep').hidden = false;
  $('#stage').textContent = number + '　/　' + title;
  $('#stageGoal').textContent = level === 'easy' ? '简单　·　18 对 · 26 步 · 180 秒' : '普通　·　32 对 · 44 步 · 240 秒';
  if (!demo) $('#stageGoal').textContent = level === 'easy' ? '简单 · 18 对 · 180 秒' : '普通 · 32 对 · 240 秒';
  $('#owned').textContent = '已收集　' + roster.filter(unlocked).length + ' / ' + roster.length;

  function render() {
    $('#slots').replaceChildren(...draft.map((id,i) => {
      const c = byId[id];
      const button = card(c, slot === i, () => { slot = i; focus = id; render(); });
      const skill = [c.activeSkill,c.passiveSkill,c.assistSkill][i];
      button.append(element('small','0' + (i+1) + '　' + roles[i]), photo(c,true),
        element('b',c.name),element('span',!demo && i===0 && !practiceAllowed(skill) ? '主动待接入' : skill.skillName));
      return button;
    }));
    $('#roster').replaceChildren(...roster.map(c => {
      const button = card(c, focus === c.id, () => {
        if (!locked) voice(c.id,'select',true);
        focus = c.id;
        render();
      });
      const locked = !unlocked(c);
      button.classList.toggle('locked', locked);
      button.append(photo(c),element('b',c.name),element('small', locked ? '未解锁' :
        roles[draft.indexOf(c.id)] || '好感 ' + love(c.id)));
      return button;
    }));
    $('.members>p').textContent = (!demo ? '步数为挑战目标，超出后仍可继续。' : '选择位置和头像后，在详情中确认换位。') +
      (bonuses(draft) || '本队暂无组合加成');
    const c = byId[focus], aff = love(focus), index = draft.indexOf(focus);
    const panel = $('#details');
    const heading = element('div');
    const info = element('div');
    info.append(element('small',c.series + ' · ' + c.rarity + ' / ' + c.role),element('h2',c.name),element('span','好感 ' + aff));
    heading.append(photo(c),info);
    panel.replaceChildren(heading);
    for (const [label,s] of [['主动',c.activeSkill],['终极',c.ultimateSkill],['辅助',c.passiveSkill],['支援',c.assistSkill]]) {
      const row = element('article');
      const spend = s.energyCost ? '　' + (s.energyCost - (aff >= upgrade ? 5 : 0)) + (label === '主动' ? ' 能量' : ' 终极值') : '';
      row.append(element('small',label),element('b',s.skillName),element('small',spend),element('p',describeSkill(s)+(s.duration?' · '+s.duration+'秒':'')+(s.cooldown?' · 冷却'+s.cooldown+'秒 · 每局'+s.effect.limit+'次':'')));
      panel.append(row);
    }
    const story = element('button',aff < bondStory ? '好感 3 解锁「' + c.dialogue[0] + '」' : '阅读「' + c.dialogue[0] + '」 ▸');
    story.disabled = aff < bondStory || !unlocked(c);
    story.onclick = () => bond(c);
    const equip = element('button',!unlocked(c) ? '累计通关 ' + c.wins + ' 次解锁' :
      index === slot ? '已担任' + roles[slot] : (index >= 0 ? '换位至' : '设为') + roles[slot]);
    equip.id = 'equip';
    equip.disabled = !unlocked(c) || index === slot;
    equip.onclick = () => {
      if (index >= 0) draft[index] = draft[slot];
      draft[slot] = focus;
      voice(focus,slot===0?'leader':'join',true);
      render();
    };
    panel.append(story,element('p',aff >= upgrade ? '已强化 · 双技能消耗 −5' : '好感 6 强化 · 双技能消耗 −5'),equip);
  }
  const preset=$('#preset'), info=$('#presetInfo');
  const describe=()=>{info.textContent=profile.presets?.[preset.selectedIndex]?.map(id=>byId[id].name).join(' · ')||'未保存';};
  preset.onchange=describe;
  $('#saveTeam').onclick=()=>{
    profile.presets ??= {};
    profile.presets[preset.selectedIndex]=[...draft];
    save(); describe();
  };
  $('#useTeam').onclick=()=>{
    const ids=profile.presets?.[preset.selectedIndex];
    if(!ids) {info.textContent='请先保存当前阵容';return;}
    draft.splice(0,3,...ids);
    focus=draft[slot];
    render();
  };
  describe();
  render();
  return new Promise(resolve => {
    $('#deploy').onclick = () => {
      if (!confirmTeam(draft)) return;
      $('#prep').hidden = true;
      resolve();
    };
  });
}

function controls(blocked) {
  const run = profile.run;
  $('#powers').hidden = !run?.ids;
  if (!run?.ids) return;
  const [leader,support,assist] = team();
  for (const skill of [leader.activeSkill,leader.ultimateSkill]) {
    const button = $('#' + skill.skillType + 'Skill');
    const active = skill.skillType === 'active';
    const gauge = element('progress');
    gauge.max = active ? 100 : 60;
    gauge.value = run[meter(skill)];
    button.title = describeSkill(skill);
    button.replaceChildren(element('b',(active ? '✧ ' : '✦ ') + skill.skillName),
      element('small',(active ? '能量 ' : '终极 ') + gauge.value + '/' + gauge.max),gauge,element('small'));
  }
  $('#boosts').replaceChildren(...[support,assist].map((c,i) => {
    const s = i ? c.assistSkill : c.passiveSkill;
    const row = element('span');
    row.title = c.name + ' · ' + s.description;
    row.append(photo(c),element('small',(i ? '支援 ' : '辅助 ') + s.skillName +
      (i ? ' ' + (1-run.assist) + '/1' : ' ×' + run.passive)));
    return row;
  }));
  $('#synergy').textContent = [!demo && stepSummary(run),bonuses(run.ids)].filter(Boolean).join(' / ');
  refresh(blocked);
}

function refresh(blocked) {
  const r=profile.run;
  if(!r?.ids) return;
  const [leader]=team(), now=Date.now();
  for(const skill of [leader.activeSkill,leader.ultimateSkill]) {
    const button=$('#'+skill.skillType+'Skill');
    const lock=reason(skill,r,now);
    button.disabled=blocked || !!lock;
    const label=(lock || '释放 '+cost(skill,r))+' · 余'+(skill.effect.limit-r[skill.skillType+'Count'])+'次';
    if(button.lastChild && button.lastChild.textContent!==label) button.lastChild.textContent=label;
  }
  const info=[];
  if(r.free && r.freeUntil>now) info.push('免费 ×'+r.free+(r.freeUntil<Number.MAX_SAFE_INTEGER?' '+Math.ceil((r.freeUntil-now)/1000)+'s':''));
  if(r.shields) info.push('护盾 ×'+r.shields);
  if(r.rescue) info.push('紧急保护已就绪');
  if(r.support) info.push('辅助储能 '+r.support);
  for(const [k,name] of Object.entries({echo:'共鸣',chorus:'得分翻倍',turbo:'充能加速',field:'唐笑'})) {
    if(r[k]>now) info.push(name+' '+Math.ceil((r[k]-now)/1000)+'s');
  }
  if(r.forecast.length) info.push(r.forecast.map((path,i)=>{
    const pos=p=>(p.row+1)+','+(p.col+1);
    return (i+1)+'. '+pos(path[0])+' → '+pos(path.at(-1));
  }).join(' / '));
  const text=info.join(' · ');
  if($('#effects').textContent!==text) $('#effects').textContent=text;
}

async function target(skill,n) {
  const kind=skill.effect.kind;
  if(!['charge','rotate','region'].includes(kind)) return {};
  const dialog=$('#aim'), fields=$('#params');
  dialog.querySelector('h2').textContent=skill.skillName;
  dialog.querySelector('p').textContent=kind==='charge' ?
    '辅助储能上限 30，之后每次配对转入至多 10 点终极值。' : skill.description+'。从 1 开始计数。';
  fields.replaceChildren();
  function add(name,label,values,initial) {
    const row=element('label',label), select=element('select');
    select.name=name;
    for(const [value,text] of values) select.add(new Option(text,value));
    if(initial) select.value=initial;
    row.append(select);
    fields.append(row);
  }
  const numbers=Array.from({length:n},(_,i)=>[i,i+1]);
  if(kind==='charge') {
    const r=profile.run, price=cost(skill,r);
    const amount=Math.ceil((100-r.energy+price)*.6);
    const choices=[];
    if(amount>price) choices.push(['leader','主角色 · 净增 '+(amount-price)]);
    if(!r.support) choices.push(['support','辅助角色 · 储能 +'+Math.min(30,amount)]);
    add('to','充能对象',choices);
  }
  if(kind==='rotate') {
    add('axis','方向',[['row','行 →'],['col','列 ↓']]);
    add('index','序号',numbers);
  }
  if(kind==='region') {
    for(const [name,label] of Object.entries({top:'起始行',bottom:'结束行',left:'起始列',right:'结束列'})) {
      add(name,label,numbers,['bottom','right'].includes(name)?2:0);
    }
  }
  if(kind!=='charge') {
    const map=element('div');
    map.id='aimMap';
    map.style.gridTemplateColumns='repeat('+n+',1fr)';
    const form=dialog.querySelector('form');
    const value=name=>Number(form.elements.namedItem(name)?.value);
    function highlight() {
      [...map.children].forEach((tile,i)=>{
        const r=Math.floor(i/n), c=i%n;
        const selected=kind==='rotate' ? (form.elements.axis.value==='row'?r:c)===value('index') :
          r>=value('top') && r<=value('bottom') && c>=value('left') && c<=value('right');
        tile.classList.toggle('marked',selected);
      });
    }
    for(const tile of $('#board').children) {
      const square=element('span');
      if(tile.firstElementChild) square.append(tile.firstElementChild.cloneNode());
      map.append(square);
    }
    fields.prepend(map);
    fields.onchange=highlight;
    highlight();
  } else fields.onchange=null;
  dialog.returnValue='cancel';
  dialog.showModal();
  await new Promise(resolve=>dialog.onclose=resolve);
  if(dialog.returnValue!=='ok') return null;
  const values=Object.fromEntries(new FormData(dialog.querySelector('form')));
  for(const k of ['top','bottom','left','right','index']) if(k in values) values[k]=Number(values[k]);
  return values.to || values;
}
function results() {
  const r = profile.run;
  const gains = Object.entries(r.gains).map(([id,n]) => {
    const button = element('button',byId[id].name + ' +' + n + ' ▷');
    button.title = '听取好感语音';
    button.onclick = () => voice(id,'affection',true);
    return button;
  });
  const gainsLine = element('p',gains.length ? '好感 ' : '本局好感未变化');
  gainsLine.append(...gains);
  $('#rewards').replaceChildren(
    element('b',(r.practice ? stepSummary(r)+' · ' : '')+'主动 ' + r.activeCount + '　终极 ' + r.ultimateCount + '　辅助 ' + r.passive + '　支援 ' + r.assist),
    gainsLine,
    ...r.rewards.map(text => {
      const actor = roster.find(c=>text==='新伙伴 · '+c.name);
      if (!actor) return element('div',text);
      const button = element('button',text+' ▷');
      button.onclick = () => voice(actor.id,'unlock',true);
      return button;
    }));
}

function animate(skill) {
  const dialog = $('#cutin');
  const [leader] = team();
  accent(leader.id+'_'+skill.skillType);
  voice(leader.id,skill.skillType,true);
  dialog.dataset.actor=leader.id;
  dialog.dataset.type=skill.skillType;
  dialog.querySelector('img').src = leader.skillImage || leader.illustration;
  dialog.querySelector('small').textContent = leader.name + (skill.skillType === 'active' ? '　/　主动' : '　/　终极');
  dialog.querySelector('h2').textContent = skill.skillName;
  dialog.querySelector('p').textContent = describeSkill(skill);
  dialog.showModal();
  burst(dialog);
  return new Promise(resolve => {
    const timer = setTimeout(() => dialog.close(), lite() ? 350 : 1250);
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclose = () => { clearTimeout(timer); resolve(); };
  });
}
export const party = { prepare, controls, refresh, target, animate, results };
