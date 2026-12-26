import { cast } from './chapters.js?v=encore21';

export const roles = ['主角色', '辅助', '支援'];
export const bondStory = 3;
export const upgrade = 6;
export const combinations = [
  ['duet',['anon','tomori'],'双星','连击能量 +3'],
  ['flash',['anon','soyo'],'定格','免费配对 +30 分'],
  ['beat',['tomori','taki'],'合奏','连击窗口 +1.5 秒，提示多预测一对'],
  ['compute',['sakiko'],'合奏','全队充能 +20%'],
  ['hug',['anon','anon_doll'],'替身','开局护盾 +1'],
  ['luck',['taffy','rana'],'奇遇','随机奖励概率 +20 个百分点']
].map(([id,ids,name,description]) => ({id,ids,name,description}));
export const links = ids => combinations.filter(c => c.ids.every(id => ids.includes(id)));

function character(id, rarity, wins, role, active, ultimate, passive, assist, dialogue) {
  const actor = cast[id];
  const skill = (skillType, skillName, description, effect, energyCost = 0, cooldown = 0, duration = 0) => ({
    skillId: id + '-' + skillType, skillName, skillType, description, energyCost,
    cooldown, duration, effect, unlockCondition: '已收集'
  });
  function action(type, [name, description, effect, duration = 0, limit = 2, cooldown = 8]) {
    return skill(type,name,description,{kind:effect,limit},type === 'active' ? 30 : 60,cooldown,duration);
  }
  function boost(type, [name, trigger, condition, amount, meter = 'energy']) {
    return skill(type, name, condition + '，' + (meter === 'energy' ? '能量' : '终极值') + ' +' + amount
      + (type === 'assist' ? '（每局一次）' : ''), { trigger, amount, meter });
  }
  return {
    id, name: actor.name, avatar: actor.avatar, illustration: actor.portrait, role,
    skillImage: id === 'taffy' ? './assets/cast/taffy-laugh.webp' : null,
    series: id === 'taffy' ? '永雏塔菲' : id === 'sakiko' ? 'Ave Mujica' : 'MyGO!!!!!',
    rarity, wins, affection: 0, dialogue, combinationEffects: combinations.filter(c => c.ids.includes(id)),
    activeSkill: action('active',active), ultimateSkill: action('ultimate',ultimate),
    passiveSkill: boost('passive', passive), assistSkill: boost('assist', assist)
  };
}

export const roster = [
  character('anon','SR',0,'规则操控',
    ['闪亮登场','下一次成功配对免费','free',0,2],
    ['双重聚光','两次成功配对免费','double',15,1],
    ['合拍','combo','手动连击',5], ['补光','third','手动消除第 3 对',18],
    ['另一张底片','照片洗了两遍，因为第一张里的你闭眼了。','不过我悄悄留下来了。那天你笑得最开心的，就是这一张。']),
  character('tomori','SSR',0,'连击辅助',
    ['共鸣','连击窗口延长至 9 秒，连击能量 +6','echo',18,3],
    ['群星和声','连击得分 ×2','chorus',18,1],
    ['拾星','manual','手动配对',2], ['回声','half','消去一半时',20,'ultimate'],
    ['透明书签','夹在歌词里的那片叶子，还记得吗？','我把它做成了书签。这样，下次就能从我们停下来的地方接着读了。']),
  character('taki','SR',0,'战术辅助',
    ['精准节奏','标记最优配对，重排延后 2 秒','guide',0,4,4],
    ['预演','预测 3 对路径，重排延后 5 秒','forecast',0,2],
    ['切分音','even','每手动消除 2 对',6,'ultimate'], ['预备拍','first','首次手动配对',15],
    ['多录的四拍','耳机给你。先别按下一首。','最后那四拍是给你留的。下次，换你来数开始。']),
  character('soyo','SR',0,'棋盘操控',
    ['温柔调度','循环移动一行或列，下次重排固定该行或列','rotate',0,4,4],
    ['重编乐谱','重排选区，下次自动重排固定该区域','region'],
    ['茶歇','manual','手动配对',3,'ultimate'], ['续杯','miss','首次配对失误',16],
    ['第二只茶杯','今天没排练，你也来啦。','嗯，水刚好烧开。你常坐的那把椅子，我一直没收。']),
  character('rana','SSR',1,'随机机制',
    ['即兴演奏','随机交换至多 3 组，30% 额外获得一步','jam',0,3],
    ['自由返场','随机换位，50% 获得 3 步，否则获得 2 次护盾','encore'],
    ['拨弦','even','每手动消除 2 对',4], ['安可','cast','首次发动主动技能',20,'ultimate'],
    ['屋顶的猫','小猫只肯听半首歌。你呢？','那就坐近一点。后半首，只弹给你听。']),
  character('taffy','SSR',1,'特殊机制',
    ['唐笑领域','随机交换两组，30% 获得一次护盾','laugh',0,3],
    ['唐笑狂欢','每 4 秒一次换位，每次 40% 获得一步，最多 3 次','field',12,1],
    ['加速','combo','手动连击',5,'ultimate'], ['降落伞','quarter','剩四分之一时',30],
    ['纸飞机航线','你看，塔菲的飞机飞回来了！','原来你在背面写了回信呀。那就再飞一趟。']),
  character('sakiko','SSR',2,'能量辅助',
    ['旋律接续','补主角缺口的 60% 或为辅助充能，冻结重排 3 秒','charge',0,2,12],
    ['群星齐奏','全队充能 +50%，冻结重排 6 秒','turbo',20,1],
    ['和声','even','每手动消除 2 对',7], ['再现部','combo','首次手动连击',18,'ultimate'],
    ['未完成的谱子','钢琴上放着一张没写完的谱子。','最后两小节，能请你和我一起写完吗？']),
  character('anon_doll','SR',2,'防御辅助',
    ['玩偶守护','抵消下一次配对失误的步数损失','shield',0,2],
    ['最后的拥抱','首次耗尽时间或步数时，补充 15 秒和 3 步','rescue',0,1],
    ['棉花糖','even','每手动消除 2 对',3,'ultimate'], ['暖手','third','手动消除第 3 对',24,'ultimate'],
    ['口袋里的纸条','玩偶的口袋里，露出了一角粉红色的纸。','上面画了一个笑脸，下面写着「今天也有好好休息吗？」'])
];
export const oldIds = { maid:'sakiko', deepseek:'sakiko', plush:'anon_doll' };
export const currentId = id => Object.hasOwn(oldIds,id) ? oldIds[id] : id;
export const byId = Object.fromEntries(roster.map(c => [c.id,c]));
