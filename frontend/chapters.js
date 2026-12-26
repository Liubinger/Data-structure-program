// 所有角色图都来自本地。没有额外表情时沿用原图，不合成表情。
// 角色图沿用原文件名，跟随模块的资源版本更新浏览器缓存。
const version = new URL(import.meta.url).search;
const picture = file => './assets/cast/' + file + '.png' + version;

function actor(name, file, lines, expressions = {}) {
  if (file === 'sakiko') {
    const sheet = './assets/cast/sakiko.svg' + version;
    return { name, avatar:sheet+'#face', portrait:sheet+'#full', expressions, lines };
  }
  if(file==='taffy'){
    expressions.excited=expressions.excitedPortrait='./assets/cast/taffy-laugh.webp';
  }
  const avatar = picture(file);
  const portrait = ['taffy','anon-plush'].includes(file) ? avatar : picture(file + '-full');
  return { name, avatar, portrait, expressions, lines };
}

export const greetings = {
  anon:'给你留了靠窗的位子！今天的第一张合照，咱俩先拍吧。',
  tomori:'你来了。今天的第一句歌词，我想先念给你听。',
  taki:'耳机分你一边。上次你说喜欢的那段，我重新录了。',
  soyo:'还是上次那杯茶？这次正好放凉到你喜欢的温度了。',
  rana:'猫把座位让给你了。今天想听哪首？',
  taffy:'接好！这架纸飞机，今天只飞到你手里。',
  sakiko:'上次没弹完的那一段，今天想先弹给你听。',
  anon_doll:'口袋里有两颗糖。你先挑，我不偷看。'
};

export const cast = {
  tomori: actor('高松灯', 'tomori', {
    start: '我们……一起把它们找回来吧。', pair: '嗯，这两张原来挨在一起。',
    combo: '连起来了，像星座一样。', rush: '一口气找到了这么多！',
    low: '钟快响了。还有一点点。', lost: '没关系，我会留下来陪你找的。', won: '这次，一张也没弄丢。'
  }),
  anon: actor('千早爱音', 'anon', {
    start: '左边归我，右边就交给你啦！', pair: '找对了！', combo: '诶，你连下一对都看好了？',
    rush: '等一下，我还没来得及夸你呢！', low: '快看时间！要不要用一次提示？',
    lost: '差一点就好啦。换我先找一对？', won: '完美收工！这张我要留作纪念。'
  }),
  soyo: actor('长崎素世', 'soyo', {
    start: '先从看得清的地方开始吧。', pair: '正好是一对呢。', combo: '手很稳嘛。',
    rush: '看来不用我帮忙了呢。', low: '再看一眼边角，别着急。', lost: '歇一会儿吧，茶还热着。', won: '真好，大家都在这里了。'
  }),
  taki: actor('椎名立希', 'taki', {
    start: '跟上节奏。准备好了？', pair: '对，就是这里。', combo: '节奏不错，继续。',
    rush: '这么快？我都快跟不上了。', low: '没多少时间了，先找近的！', lost: '刚才那一段，再来一次吧。', won: '最后一下，刚刚好。'
  }),
  rana: actor('要乐奈', 'rana', {
    start: '有趣。开始吧。', pair: '找到了。', combo: '再来。', rush: '好快。喜欢。',
    low: '快打铃了。', lost: '再玩一次？', won: '结束了。去吃抹茶芭菲吧。'
  }),
  taffy: actor('永雏塔菲', 'taffy', {
    start: '准备好了吗？塔菲要开始数啦。', pair: '这一对算你的。', combo: '你是不是偷偷练过了？',
    rush: '等等，塔菲数不过来了！', low: '时间不多了，别忘记提示呀。', lost: '这次不算，塔菲陪你再来。', won: '全找到了！说好要留一张给塔菲哦。'
  }),
  sakiko: actor('丰川祥子','sakiko',{
    start:'准备好了吗？那就从第一小节开始吧。', pair:'正好一对。', combo:'保持这个节奏。', rush:'真是令人惊喜！',
    low:'时间不多了，先看相邻的照片。', won:'最后一个音，落得恰到好处。', lost:'没关系，明天再一起练习吧。'
  }),
  anon_doll: actor('爱音玩偶','anon-plush',{
    start:'把我放在桌角就好啦。', pair:'一模一样！', combo:'再抱一对。', rush:'口袋快装满啦！',
    low:'要来不及啦。', won:'一个也没落下！', lost:'先抱一下吧。'
  })
};

// 前六种供简单局使用，普通局再加入两张独立头像。
export const tiles = ['tomori','anon','taki','rana','soyo','taffy','sakiko','anon_doll']
  .map(id => ({ id, name: cast[id].name, src: cast[id].avatar }));

export const chapters = [
  {
    title: '窗边的信封', lead: 'anon', partner: 'tomori',
    intro: [
      ['anon', '等一下，别关窗！刚才有个信封被风吹开了，里面的照片飞得到处都是。'],
      ['tomori', '是我带来的……每张都洗了两份。一份留给自己，另一份想送给照片里的人。', 'thoughtful'],
      ['anon', '那我们就照着照片找吧。两张一样的放在一起，谁也不会少拿一份。']
    ],
    end: [
      ['tomori', '这张拍糊了。可我记得，那天大家都笑得停不下来。'],
      ['anon', '我也记得！你看，照片背后还空着呢。要不要写点什么？']
    ],
    choices: [
      ['写上那天的日期', 'tomori', '好。以后翻到这页，我就知道，原来那天是星期三。'],
      ['画一颗小星星', 'anon', '那我在旁边也画一颗。两颗连起来，是我们最小的星座！', 'excited']
    ]
  },
  {
    title: '迟到的合照', lead: 'taki', partner: 'soyo',
    branches: ['照片上的日期……那天不是我们第一次合练吗？', '背面这两颗星星，倒像乐谱上的反复记号。'],
    intro: [
      ['soyo', '还有个问题。洗出来的照片里，好像没有拍照的人呢。'],
      ['taki', '……那就再拍一次。这次把相机架在窗台上。先帮我把桌子上的照片收起来吧。']
    ],
    end: [
      ['soyo', '定时十秒。立希，你不用跑那么快的。'],
      ['taki', '上次也是十秒，结果只拍到了我的半个袖子。这次站哪儿？']
    ],
    choices: [
      ['把中间的位置留给她', 'soyo', '好啊。我们一人站一边，这样谁也跑不掉了。'],
      ['一起挤到窗台前', 'taki', '近过头了啦……算了，至少大家都在。']
    ]
  },
  {
    title: '寄给明天', lead: 'rana', partner: 'taffy',
    branches: ['中间的立希，笑了。', '这张好近。连睫毛都能数。'],
    intro: [
      ['taffy', '最后一封要寄给谁？收件人那一栏，怎么只写了「明天」？'],
      ['rana', '明天也来这里的人。'],
      ['taffy', '那就再找一遍，凑齐这一套。明天打开信封的人，肯定会笑出来吧。']
    ],
    end: [
      ['taffy', '信封装得鼓鼓的。再塞一张，可能就要散开啦。'],
      ['rana', '还差一句话。写什么？']
    ],
    choices: [
      ['明天，还是这个时间见', 'rana', '嗯。明天见。'],
      ['下次换你来拍吧', 'taffy', '说定了！下次你也要站进镜头里哦。']
    ]
  },
  {
    title:'没写地址的信', lead:'sakiko', partner:'anon_doll',
    branches:['约定的时间到了。信还在。','相机已经架好，可镜头前只有一只玩偶。'],
    intro:[['sakiko','信封上写的是明天。按这个地址，邮差每天都得再等一天。'],
      ['anon_doll','那就把我也装进去。等有人打开，我就说，今天到啦！']],
    end:[['sakiko','信背面有一行很浅的字。像是写在上一页，笔尖压下来的。'],
      ['anon_doll','给……第一次上台的我。要把它送去哪儿？']],
    choices:[['去找排练室的钥匙','sakiko','钥匙一直在门上。是有人在等我们。'],
      ['把信放进吉他包','anon_doll','拉链别全拉上，留个缝，我也想听。']]
  },
  {
    title:'半拍的空白', lead:'anon', partner:'taki',
    branches:['门没锁！我还以为得爬窗呢。','谁在我包里塞了封信？还有一撮粉色的毛。'],
    intro:[['anon','第一场演出前我写的。那天手抖，连自己的名字都写错了。'],
      ['taki','可是前奏一响，你就没抖了。'],['anon','因为你多敲了一下鼓。我还以为自己进早了！']],
    end:[['taki','那一下是给你的。台下太吵了，怕你听不见。'],['anon','今晚重录，要不要把它剪掉？']],
    choices:[['保留那一拍','taki','行。下次也听着这一下进。'],['把它留在花絮里','anon','那花絮的名字就叫「立希的小秘密」。']]
  },
  {
    title:'灯熄之前', lead:'tomori', partner:'soyo',
    branches:['耳机里有一下很轻的鼓声。像敲门。','花絮的最后，有大家一起笑的声音。'],
    intro:[['soyo','最后这张照片全黑了。按快门的时候刚好关了灯。'],
      ['tomori','等一下。放大一点……窗户上，有五个人的影子。']],
    end:[['soyo','把它放在相册的最后一页吧。'],['tomori','最后一页……可以留白吗？']],
    choices:[['明天再拍一张','tomori','嗯。明天的我们，和今天会有一点不一样。'],
      ['给下一封信留个位置','soyo','那就夹一只空信封。等你回来拆。']]
  }
];

export const second = {
  anon:['吉他包的夹层','那天的拨片找到了！它一直卡在夹层里。','给你保管吧。下次上台前，我就有理由来找你了。'],
  tomori:['雨的名字','以前写雨，我只写过淋湿的鞋。','现在还想写，两个人走在一把伞下的声音。'],
  taki:['节拍器','今天没带节拍器。你能替我数四下吗？','慢了半拍……算了，今天就按你的速度来。'],
  soyo:['第二杯茶','你来的时候水刚好开。','哪有什么碰巧。我记得你下课的时间呀。'],
  rana:['空椅子','猫趴在你的椅子上睡着了。','别叫醒它。我的这把椅子够宽。'],
  taffy:['返航','第一次飞回来的纸飞机，我还没拆。','因为一拆就飞不动啦。你读给我听吧。'],
  sakiko:['四手联弹','谱子上有两个声部，一个人弹不了。','所以，我一直在等你来。'],
  anon_doll:['口袋里的春天','今天口袋里多了一朵干花。','你低头看看，另一朵在你那边哦。']
};

export const exchanges = [
  [['anon','sakiko'],['anon','祥子，这里的休止符，我总是数得太快。'],['sakiko','看我的手。等我抬起手腕，你再进来。']],
  [['tomori','sakiko'],['tomori','祥子……这页谱子，我还能留着吗？'],['sakiko','当然。那行歌词，本来就是你写的。']],
  [['anon','anon_doll'],['anon','等一下，合照里怎么有两个我？'],['anon_doll','今天我负责笑，你负责弹吉他！']]
];
