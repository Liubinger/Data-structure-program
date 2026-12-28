import {chapters} from './chapters.js';
import {profile,save,love,team} from './skills.js';
import {roster} from './characters.js';
import {lite} from './presentation.js';
import {demo} from './mode.js';
const $=id=>document.getElementById(id);
const node=(tag,text)=>{
  const e=document.createElement(tag);
  e.textContent=text;
  return e;
};

export function meters(s){
  const now=Date.now(),t=s?.tactics;
  const fever=t?.feverUntil>now;
  const left=fever?t.feverUntil-now:t?.last?t.comboUntil-now:0;
  $('beatLabel').textContent=fever?'FEVER +50':left>0?(t.perfect?'完美 +5 · ':'')+t.chain+' 连':'';
  $('beatMeter').hidden=!(left>0);
  $('beatMeter').value=left>0?left/(fever?6000:t.comboUntil-t.last):0;
  $('shiftMeter').hidden=!s?.nextShuffle;
  $('shiftMeter').value=s?.nextShuffle?Math.max(0,(s.nextShuffle-now)/(s.interval*1000)):0;
  $('playfield').classList.toggle('fever',fever);
  if(!(s?.mistUntil>now))for(const b of document.querySelectorAll('.foggy'))b.classList.remove('foggy');
}
// 只呈现服务端返回的评价。旧服务不返回 criteria 时保留原摘要。
export function showRating(s){
  const r=s.report,won=s.status==='won',training=s.challenge?.kind==='training';
  const rating=$('rating');
  rating.open=false;
  rating.hidden=!won||training||!r?.criteria;
  $('grade').textContent=s.stars&&!training?'★'.repeat(s.stars)+'☆'.repeat(3-s.stars)+'　通关 / 剩时 ≥30% 且余 3 步 / 无道具':'';
  $('report').replaceChildren();
  if(!r)return;
  if(won&&!training)$('report').append(node('strong',r.rank));
  $('report').append(node('span','最高 '+r.best+' 连 · 失误 '+r.misses+' · 道具 '+r.props+' · 冻结 '+r.freezes));
  if(rating.hidden)return;
  const labels={time30:'剩余时间 ≥ 30%',time55:'剩余时间 ≥ 55%',noProps:'不使用提示或手动重排',clean:'零失误',chain:'至少 5 连击'};
  const list=rating.querySelector('ul');
  list.replaceChildren();
  const missed=[];
  for(const [key,label] of Object.entries(labels)){
    const ok=r.criteria[key];
    const li=node('li',(ok?'达成　':'未达成　')+label);
    li.classList.toggle('missed',!ok);
    list.append(li);
    if(!ok)missed.push(label);
  }
  const hint=missed.length===1?'SSS 还差一项 · '+missed[0]:
    missed.length?'SSS 还差 '+missed.length+' 项 · 查看目标':'SSS 全部达成 · 查看详情';
  rating.querySelector('summary').textContent=hint;
}
let countFrame;
export function celebrate(s){
  cancelAnimationFrame(countFrame);
  if(lite())return;
  const start=performance.now();
  function count(now){
    const fraction=Math.min(1,(now-start)/620);
    $('points').textContent=Math.round(s.score*(1-(1-fraction)**3));
    if(fraction<1)countFrame=requestAnimationFrame(count);
  }
  countFrame=requestAnimationFrame(count);
}

const letters={
  anon:['今天拍的合照，发哪张好？','第一张吧','笑场那张','那张大家刚好都看着镜头呢。','被你发现了，其实我也最喜欢这张。'],
  tomori:['我想把今晚的事写成歌。第一句要从哪里开始？','从窗边开始','从散场开始','风把纸吹到你脚边……我记下来了。','原来，结束也可以是第一句。'],
  taki:['明天几点来？我提前借教室。','早一点','放学再去','那我带两个饭团。','好，我帮你留门。'],
  soyo:['茶泡好了。今天要加点什么？','一片柠檬','就这样吧','我还留了两块柠檬饼干。','那就陪我慢慢喝完吧。'],
  rana:['抹茶。还剩一半。','留给我','你吃吧','快来。要化了。','好人。下次分你。'],
  taffy:['刚才那一局，塔菲是不是很厉害？','超厉害','再来一局','哼哼，录下来了喵。','先说好，这次你别眨眼。'],
  sakiko:['方才的旋律，您更喜欢哪一段？','开头的独奏','最后的合奏','那段我只弹给你听。','下次，我会把最后一拍留给你。'],
  anon_doll:['书包里有点挤，可以换个位置吗？','坐在琴盒上','靠着窗边','好高呀！这就是舞台吗？','我会帮你看着放学的路。']
};
const birthday=$('birthday');
birthday.value=localStorage.getItem('link.birthday')||'';
birthday.onchange=()=>{
  const value=birthday.value.trim();
  if(value && (!/^\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse('2000-'+value))||
    new Date('2000-'+value).toISOString().slice(5,10)!==value)){
    $('dateStatus').textContent='请输入有效月日，例如 04-12';return;
  }
  localStorage.setItem('link.birthday',value);
  $('dateStatus').textContent=value?'已保存到本机':'已取消生日提醒';
};
function inbox(){
  const box=$('inbox').querySelector('article'),date=new Date(),hour=date.getHours();
  const day=[date.getMonth()+1,date.getDate()].map(v=>String(v).padStart(2,'0')).join('-');
  const mail=profile.mailbox||{};
  const hero=team()[0];
  const greeting=hour<6||hour>=22?'这么晚还醒着？听完这首就去睡吧。':hour<12?'早安。今天也一起去学校吧。':hour<18?'下午好。放学一起去排练室吗？':'晚上好，今天的练习辛苦了。';
  box.replaceChildren(node('h3',hero.name),node('p',greeting));
  const holiday=day===localStorage.getItem('link.birthday')?'生日快乐，今天的安可曲只为你弹。':
    ({'01-01':'新年快乐，一起写下第一封信吧。','12-25':'圣诞快乐，窗台的礼物留给你。','05-20':'谢谢你一直在听。'})[day];
  if(holiday){
    const card=node('p',day+'　'+holiday);
    card.className='postcard';box.append(card);
    if(profile.slot){
      const cards=mail.cards??=[];
      if(!cards.includes(day)){cards.push(day);profile.mailbox=mail;save();}
    }
  }
  if(mail.cards?.length){
    const shelf=node('details','');
    shelf.append(node('summary','纪念卡 · '+mail.cards.length+' 张'));
    for(const day of mail.cards){
      const label=({'01-01':'新年序曲','05-20':'谢谢你一直在听','12-25':'窗台上的圣诞礼物'})[day];
      const card=node('p',day+'　'+(label||'生日安可曲'));
      card.className='postcard';shelf.append(card);
    }
    box.append(shelf);
  }
  if(mail.failures>=2)box.append(node('p','连续 '+mail.failures+' 次都差一点，先来一局自由训练吧？'));
  const favorite=roster.slice().sort((a,b)=>(profile.stats?.[b.id]?.games||0)-(profile.stats?.[a.id]?.games||0))[0];
  if(profile.stats?.[favorite.id]?.games)box.append(node('p','最常同行 · '+favorite.name+'　'+profile.stats[favorite.id].games+' 场'));
  const choice=profile.album?.[0];
  if(choice!=null)box.append(node('p','还记得第一封信吗？你当时说「'+chapters[0].choices[choice][0]+'」。'));
  box.append(node('small','以不同主角色首次通关可收信。每封回复一次，好感 +1。'));
  for(const c of roster){
    const value=mail[c.id];
    if(!value)continue;
    const [question,...answers]=letters[c.id];
    const avatar=new Image();
    avatar.src=c.avatar;avatar.alt='';
    const heading=node('h3',c.name);
    heading.prepend(avatar);
    const message=node('p',question);
    message.className='received';
    box.append(heading,message);
    if(value>1){
      const sent=node('p','我　'+answers[value-2]),reply=node('p',answers[value]);
      sent.className='sent';reply.className='received';box.append(sent,reply);
    }
    else for(const i of [0,1]){
      const b=node('button',answers[i]);
      b.onclick=()=>{
        if(mail[c.id]!==1)return;
        mail[c.id]=2+i;
        profile.affection[c.id]=love(c.id)+1;
        save();inbox();
      };
      box.append(b);
    }
  }
}
for(const button of document.querySelectorAll('.mailOpen'))button.onclick=()=>{inbox();$('inbox').showModal();};
for(const id of ['inbox','walk'])$(id).querySelector('.close').onclick=()=>$(id).close();

const lessons=demo ? [
 ['把照片连起来','清空棋盘即可通关，分数用来排名。点两张相同的照片。连线最多转两次弯，也可以沿棋盘外缘走。'],
 ['三个人，一支乐队','先点编队位置，再选角色。主角色消耗能量发动技能，辅助和支援自动触发。点角色可看消耗和次数。'],
 ['跟上节拍','选中的照片在定时重排时留在原位。提示保护一轮。1 秒内再配对额外充能 5 点。每 5 连冻结重排，10 连开启 6 秒 FEVER，每对加 50 分。'],
 ['融冰与迷雾','冰晶锁住的位置不能选，先消除它上下左右的照片。雾会自行消散。章节首领把两种规则放在一起。'],
 ['从训练开始','在开始游戏的玩法菜单选择自由训练。不限步数和时间，不计入排行与养成。正式挑战前选择本机槽位即可保存进度。']
] : [
 ['连接照片','选择两张相同的照片，连线最多转两次弯，可经过棋盘外围一格。'],
 ['剧情编队','配对由服务器判定。连续配对可以充能，超出步数目标仍可继续。换位、预测和加时请在Mock剧情版中体验。'],
 ['联网对局','清空棋盘即可通关。每对 100 分，每局可提示 3 次、重排 2 次。暂停时仍然计时。']
];
let step=0;
const walk=$('walk'),[prev,next]=walk.querySelectorAll('footer button');
function lesson(){
  walk.querySelector('h2').textContent=(step+1)+' / '+lessons.length+'　'+lessons[step][0];
  walk.querySelector('article').textContent=lessons[step][1];
  prev.disabled=step===0;
  next.textContent=step===lessons.length-1?(demo?'进入训练':'完成'):'下一页';
}
prev.onclick=()=>{step--;lesson();};
next.onclick=()=>{
  if(step<lessons.length-1){step++;lesson();return;}
  walk.close();
  if(demo){$('begin').click();$('variant').value='training';$('variant').onchange();}
};
$('guide').onclick=()=>{step=0;lesson();walk.showModal();};

const failures=new Set();
function missing(url){
  failures.add(url);
  const feedback=$('assetIssue');
  feedback.hidden=false;
  feedback.textContent='有 '+failures.size+' 个资源未加载，点此收起';
  feedback.title=[...failures].join('\n');
  feedback.onclick=()=>feedback.hidden=true;
}
document.addEventListener('error',e=>{
  if(e.target instanceof HTMLImageElement)missing(e.target.src);
},true);
document.fonts.ready.then(()=>{for(const f of document.fonts)if(f.status==='error')missing(f.family);});
document.addEventListener('mediafail',e=>missing(e.detail));
let frames=0,since=performance.now();
function measure(now){
  if($('monitor').hidden)return;
  frames++;
  if(now-since>650){
    $('monitor').textContent=Math.round(1000*frames/(now-since))+' FPS · 资源 '+performance.getEntriesByType('resource').length+' · 失败 '+failures.size;
    since=now;frames=0;
  }
  requestAnimationFrame(measure);
}
$('perf').onclick=()=>{
  const m=$('monitor');m.hidden=!m.hidden;
  $('perf').textContent=m.hidden?'性能监测':'关闭监测';
  if(!m.hidden){since=performance.now();frames=0;requestAnimationFrame(measure);}
};
let idle;
function wake(){
  document.body.classList.remove('hideMouse');
  clearTimeout(idle);
  if(document.fullscreenElement)idle=setTimeout(()=>document.body.classList.add('hideMouse'),3000);
}
document.addEventListener('fullscreenchange',wake);
document.addEventListener('pointermove',wake);
document.addEventListener('pointerdown',e=>{
  wake();
  if(lite())return;
  const spark=node('span','✧');
  spark.className='tapStar';
  spark.style.left=e.clientX+'px';spark.style.top=e.clientY+'px';
  document.body.append(spark);
  spark.animate([{transform:'translate(-50%,-50%) scale(.5)'},{transform:'translate(-50%,-110%) scale(1.4)',opacity:0}],380).finished.then(()=>spark.remove());
});
for(let i=0;i<6;i++)$('breeze').append(document.createElement('b'));
