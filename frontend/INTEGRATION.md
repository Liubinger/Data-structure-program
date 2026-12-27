# 连连看前端对接说明（B 后端、C 引擎）

适用于 `feat/frontend-layout` 的三入口版本。团队分工和公共契约以仓库根目录 README.md 和 AGENTS.md 第 4～6 节为准。

| 入口 | 对局和排行 | 前端表现 |
| --- | --- | --- |
| [基础版](index.html) / | 基础 HTTP | 水果棋盘 |
| [后端+Mock剧情版](story.html) /story.html 或 /?story=1 | 基础 HTTP，与水果版共用同难度榜 | 角色棋盘、配音、编队、章节、本地好感与本机技能 |
| Mock剧情版 /?mock=1 | 本地 Mock、独立模拟榜 | 完整技能、限步、定时重排和特殊挑战 |

两个正式入口分开保存登录凭证。后端+Mock剧情版确认编队并结束开场后才发 POST /api/games，仅传 difficulty。刷新通过 GET /api/games/active 恢复标准 GameState，无需 tactics。选角影响剧情表现、本机进度与技能效果。配对、路径、计时、计分、胜负都由基础服务决定。后端不可用时不会自动切换到模拟局。

<a id="handoff"></a>

### 本次改动与联调入口

- Windows 启动器已从 frontend 移到仓库根目录。只保留一个 CMD，直接使用本分支 frontend 中的文件。左上角的宋体水印标明当前版本。
- 新增后端+Mock剧情版。两个联网入口复用相同的基础契约。仅在剧情界面提供本机技能反馈，取消单独计分。16 项主动和终极技能中，6 项可在本机生效，10 项标明待接入。
- 未修改后端、引擎或公共契约。以下第一阶段可以先独立验收，第二阶段需要团队确认后再开发。

| 阶段 | B · HTTP 和数据 | C · Python 引擎 |
| --- | --- | --- |
| 1 · 当前必需 | [第 2 节](#http) 的 10 个请求。登录、退出、建局、续局、查局、配对、提示、重排、放弃和排行 | [第 4 节](#engine) 的 8 个函数。请交给 B 可导入的 backend.engine 和可重复验证的棋盘用例 |
| 2 · 剧情扩展提案 | [第 3 节](#story) 增加技能、领域推进、进度查询和选项提交。扩展建局、快照和排行，保留无 mode 的基础局 | 第 4.3 节增加预测与换位等操作。第 6 节列出定时重排、冰晶及特殊关的约束 |

**联调交付**　B 请提供同源运行命令、测试地址、脱敏的建局和配对响应。C 请提供固定棋盘、坐标和期望路径。A 用同一组输入在两个联网入口核对棋盘、分数、revision 与刷新恢复，再按[第 5 节](#test)记录结果。不需要实现浏览器里的 Mock 服务。

### 后端+Mock剧情版 · 目前能用什么

**仅展示服务器分数。** 正式版不再计算本地分数，局内和结算均读取 state.score。步数为本机挑战目标（简单 26、普通 44），超出仍可继续。只有服务器可以结束对局。技能演出期间正式倒计时继续。完整技能体验请进 /?mock=1。

| 角色 | 正式版可用的本机效果 | 待后端支持 |
| --- | --- | --- |
| 千早爱音 | 下一次或限时两次成功配对不扣步数 | 正式限步和免费步 |
| 高松灯 | 连击窗口、充能 | 群星和声的连击分翻倍 |
| 椎名立希 | 辅助、支援 | 最优推荐、连续预测和重排延后 |
| 长崎素世 | 辅助、支援 | 行列移动、选区重排和保护 |
| 要乐奈 | 辅助、支援 | 随机换位及奖励 |
| 永雏塔菲 | 辅助、支援 | 随机换位、定时领域 |
| 丰川祥子 | 主角或辅助充能、全队充能加速 | 冻结自动重排 |
| 爱音玩偶 | 失误护盾 | 正式扣步保护、失败前加时加步 |

八人辅助和支援在触发条件满足时均可用。双星、合奏、替身只影响本机数值。定格加分和群星和声须由 B 计算并返回 state.score，预测增强与奇遇概率暂不启用。待接入的按钮禁用且不扣能量。技能状态只按收到的 match 结果更新，不自行判路。刷新同标签页可恢复本机记录。若请求超时但服务端已执行，前端按服务器快照恢复棋盘，不猜测丢失的技能收益。

### B、C 待办与联调顺序（提案，需团队确认）

1. **B 先扩展战术局快照**。按第 3 节区分基础局和 mode=story，保存编队、限步、能量、冷却、护盾、保护区和计时。创建、续局、配对、提示、重排都返回同一版本的状态。保留未传 mode 的基础请求。补齐独立剧情榜、进度与选项去重。
2. **C 补引擎能力**。按第 4 节实现推荐与多步预测、行列循环、区域洗牌、随机换位、定时重排、冰晶与特殊关。输入棋盘、目标、保护区和随机种子。返回新棋盘、路径或拒绝原因。换位保持各图案数量且至少有一对可消，失败保留原盘。
3. **B 接 C 并统一裁决**。新增 POST /api/games/{id}/skill 与 /pulse，按服务端时间校验能量、次数、冷却、胜负、加时和定时事件。技能、配对与重排共用 revision，冲突返回 409。服务端计算正式奖励及分数，禁止采信浏览器自报分数。
4. **A 最后切换**。团队确认后再发战术请求，映射 next_shuffle_ms 等字段，以完整快照替代本机技能状态，避免重复记账。验收需覆盖刷新、同版本双提交、超时与保护竞态、无解回滚和奖励去重。当前页面没有向后台发送这些提案字段。

**素材说明**　Mock剧情版仅供非营利学习交流，角色图片、模型及语音相关权利归各自权利人。用途说明不代表已获授权，公开分发范围仍待核实。基础版运行时不加载角色图和配音。

| 谁看 | 先做什么 | 完成后交给谁 |
| --- | --- | --- |
| B · Liubinger | [第 2 节](#http) 做会话、事务和基础接口，再按 [第 3 节](#story) 核对剧情请求与快照 | 给 A 启动命令、试跑地址、脱敏的创建与配对响应；给 C 确认函数调用和异常约定 |
| C · sjiegg | [第 4 节](#engine) 先交付八个纯函数和固定盘，再讨论技能、预测、保护区域 | 给 B 可导入的 `backend.engine`、可复现的种子和边界测试结果 |
| A · 23-567 | [第 1 节](#start) 复现页面与请求，按 [字段表](#mapping) 补齐获批后的映射 | 给 B 失败请求的路径、请求体、前后版本号和脱敏响应 |
| D · tgyygph | 对照 [待确认事项](#decisions) 主持接口讨论，再按 [第 5 节](#test) 核查证据 | 在 Issue 记录决定，审查契约和实现是否同步 |

**范围**　第 2 节和 4.1 为基础接口。第 3 节、4.3～4.6、第 6 节仅记录Mock剧情版与未来提案，不是本次正式联调要求。新增契约需团队另行确认。

<a id="start"></a>

## 1. 先跑起来

**Windows 快速试玩**　在仓库根目录双击 [启动剧情演示.cmd](../启动剧情演示.cmd)。安装 Node.js 18+ 或 Python 3.10+ 任意一种即可。启动器优先使用 Node.js，自动打开Mock剧情版。无需启动后端。

保持命令窗口打开，关闭即停止。未自动打开时复制窗口中的网址。默认使用 `http://127.0.0.1:8765/?mock=1`，若端口已占用则以实际输出为准。换端口后浏览器存档会隔离。其他系统可在 frontend 目录运行 `node preview.cjs` 或 `python3 preview.py`。详见 [先看这里](先看这里.txt)。

### 手动启动静态服务和测试

在仓库根目录打开两个终端。终端一留给静态服务，终端二执行测试。以下命令可用 Node.js 24 运行前端测试。

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
```

```sh
node --test frontend/*.test.mjs
```

- 静态演示打开 [Mock剧情版](http://127.0.0.1:8000/?mock=1)。首次登录后选三人、确认、跳过对话即可开局。默认主角色爱音，通关一次解锁乐奈、塔菲，两次解锁丰川祥子、爱音玩偶。
- 正式联调由 B 在同源提供前端和 /api 服务，打开 [基础版](http://127.0.0.1:8000/) 或 [后端+Mock剧情版](http://127.0.0.1:8000/story.html)。单独运行静态服务时只有Mock剧情版 可以独立开局。
- 正式创建仅提交 `{"difficulty":"easy"}` 或 `{"difficulty":"normal"}`。基础榜只查询 difficulty，剧情榜和进度隔离在演示环境。
- [mock-board.js](mock-board.js) 用于演示棋盘。[mock-tactics.js](mock-tactics.js) 的充能、辅助和技能状态逻辑也用于后端+Mock剧情版，联网配对结果始终取自服务器。Mock剧情版 使用随机棋局，不可作为正式路径判定或排行榜的真值来源。

### 从页面到引擎，按一次配对追踪

1. A 在 [app.js](app.js) 里选中第一格，再点同一格只取消。点第二格后锁住操作，发送两个坐标和当前版本。浏览器不发棋盘、路径、分数或倒计时。
2. B 核对临时会话、对局和版本，将坐标对象转成元组。C 先在原盘求路径，再返回移除后的独立棋盘。B 负责把路径转回 JSON 并提交新状态。
3. A 收到 `matched=true`，先在旧盘画 `path`，播放消除，再整盘替换成响应的 `state`。若 `reshuffled=true`，不要在新盘反推旧路径。若配对失败也要读取 `state`，剧情局可能已扣步或触发支援。
4. 出现异常时，在浏览器「网络 → Fetch/XHR」按 `/api/` 过滤。确认网址没有 `mock=1`。检查响应状态、JSON 外层和 `revision`，截屏前遮住 Authorization、Token 和个人信息。

| 页面操作 | 真实请求顺序（均带 `/api` 前缀） | 联调观察点 |
| --- | --- | --- |
| 登录开局 | `POST /login` → `POST /games` | 基础版直接开局，后端+Mock剧情版在开场后建局。两者均只提交 difficulty |
| 刷新 | 有凭证时 `GET /games/active` | 按原局 ID 和最新棋盘、分数、道具、时间恢复，不重复创建已有活动局 |
| 暂停、继续 | 暂停仅遮挡，继续用 `GET /games/{id}` 对时 | 恢复时可能已超时，不增加时长 |
| 重新开始 | 仍在进行时先 `POST /games/{id}/abandon`，新一轮准备完再创建 | 已结束的局不重复放弃；放弃不入榜 |
| 排名、退出 | `GET /ranking?difficulty=easy`、`POST /logout` | 榜单公开；退出后旧凭证无效，已通关成绩保留 |

固定使用同一浏览器来源，例如全程用 `127.0.0.1:8000`。切换成 `localhost:8000` 会换一份浏览器存储。正式会话、演示会话、开发会话的键分别是 `link.session`、`link.demoSession`、`link.devSession`。两人测试越权时分别登录获取两个 Token，同名也要隔离。

### 定时重排与挑战模式（Mock 已实现，正式接口待确认）

| 难度 | 边长 | 限时 | 定时重排 | 剧情步数 |
|---|---|---|---|---|
| easy | 6 | 180 秒 | 5 秒 | 26 |
| normal | 8 | 240 秒 | 3 秒 | 44 |
| hard | 10 | 225 秒 | 2 秒 | 60 |

- B 负责记录下次重排时间、触发次数和 revision。建议返回 interval、next_shuffle_ms、shuffle_count、server_now_ms。到期后同步快照，遇到并发先核对 revision。超时、通关、失败优先。后台长时间未同步时只显示最新局面，防止连续补播。
- C 在副本中打乱非空格，保留空位和每种头像出现次数，拒绝原样排列和死局。剩余头像全相同时停止定时重排。定时重排不消耗道具或步数，通常清空预测；受提示保护的一条路径见文末扩展。A 重新渲染快照。演示版使用本机时间，动画或写入期间顺延至同步完成。
- 剧情可选日常主线、每日挑战（UTC 日期决定初始局面）、无尽、主角专场和自定义。后四种不提交常规排行。自定义不发通关奖励。挑战规则与评分见 challenge.js。正式服务启用前不要向现有接口发送 hard 或上述扩展参数。
- 开发者可在 DEV 面板模拟故障或控制本局，调试命令仅由 Mock 处理，无需新增正式调试接口。

### 开发者模式

在 Mock 登录页点击「开发者模式」，或直接访问 [本机开发者入口](http://127.0.0.1:8000/?mock=1&dev=1)。进入编队页即可任选六章、使用全部八人。暂停后点「跳关 / 重新编队」并确认会结束当前局，结算后也可以重新选关。编队页的「返回普通模式」会切回正常 Mock 会话。

单独传 dev=1 对正式入口无效。开发局只使用独立的标签页会话，不写本机长期存档和排行榜。角色解锁不修改好感、强化要求和三人不重复规则。

### 角色替换

第七位为丰川祥子，角色 ID 为 `sakiko`。客户端读取本机旧档时迁移原 `deepseek` 槽位。B、C 的角色枚举和返回的 tactics.ids 应使用新 ID。充能机制、目标参数及组合标记 compute 不变。

### 扩展联调与本机存档

- 带 mock=1 的Mock剧情版整局使用 Mock。后端+Mock剧情版仅在本机模拟技能效果。正式入口不调用 skill、pulse 或进度接口。
- contract.test.mjs 使用独立回环 HTTP 服务，仅返回基础 GameState。story-api.test.mjs 检查Mock剧情版不调用网络 Fetch。story-live.test.mjs 检查后端+Mock剧情版的请求和会话隔离。三者均未连接 B 的数据库和 C 的引擎。
- 本机三个槽位按浏览器来源和演示／正式环境区分。同设备共享，昵称不用于找回，避免在多个标签页同时写一个槽位。只保存编队、好感、通关统计、成就和剧情选择。不需要存档时选择「仅本次游玩」。会话凭证和未结束棋局不进入本机长期存档。
- 剧情模拟榜只请求 mode=story。Mock 榜仅当前标签页有效，保留旧成绩但不展示。新增「雨声来信」「天台星光」为本地合成器配乐，新章节无对应语音时只显示文字。

<a id="http"></a>

## 2. B 先实现的正式 HTTP 契约

统一前缀 `/api`，表中 `/games/{id}` 的 id 是 game_id。除登录和排行榜外均使用 `Authorization: Bearer <token>`。POST 有请求体时使用 JSON。创建成功 201，其余成功 200。

| 方法与路径 | 参数 | 成功响应 |
| --- | --- | --- |
| POST /login | nickname，去首尾空白后 1～20 个可显示字符 | token、nickname |
| POST /logout | 无 | success 为 true，撤销会话 |
| POST /games | difficulty 为 easy 或 normal | state |
| GET /games/active | 无 | state 或 state 为 null |
| GET /games/{id} | 无 | state |
| POST /games/{id}/match | revision、p1、p2 | matched、path、reshuffled、state |
| POST /games/{id}/hint | revision | pair（两个坐标）、state |
| POST /games/{id}/shuffle | revision | state |
| POST /games/{id}/abandon | revision | state.status 为 lost，不入榜 |
| GET /ranking?difficulty=easy | 也支持 normal | difficulty、items，每项含 rank、nickname、score、elapsed_seconds |

完整 state 必含 game_id、difficulty、board、score、remaining_seconds、hints_left、shuffles_left、status、revision。状态为 playing / won / lost。坐标从 0 开始，HTTP 用 `{"row":0,"col":1}`，B 转为 C 的 (row, col)。0 是空位。路径包含两端及拐点，最多两拐，可经过外围一格，外围不写进 board。经典局合法配对加 100 分，无法匹配返回 200、matched=false、path=null、reshuffled=false，分数、棋盘和 revision 均不变，超时结算例外。

B 在同一事务中核对会话、归属、超时、状态、revision，调用 C，再落库和结算。一次成功写入只加一次 revision。A 每次只发一个修改请求，冲突后 GET 同步，不自动重发。暂停仅遮挡棋盘，服务端倒计时继续。排行榜仅计通关，每会话每难度保留最佳，按分数降序、用时升序、取得时间升序、记录 ID 升序。

错误示例 `{"error":{"code":"REVISION_CONFLICT","message":"游戏状态已更新，请刷新"}}`。已有错误码以 [AGENTS.md 第 5 节](../AGENTS.md) 为准。

### 2.1 B 实现时逐项核对

| 项目 | 处理方式 | 可以直接核查的结果 |
| --- | --- | --- |
| 登录 | 昵称去首尾空白，拒绝空串、控制字符和超过 20 字符。每次新建临时会话，24 小时有效，仅存 Token 摘要 | 同名两次登录的 Token 不同；退出后旧 Token 请求返回 401 |
| 创建 | 按会话检查是否有未结束局，先处理到期局。简单调用 `generate_board(6,6,6)`，普通调用 `generate_board(8,8,8)` | 首局版本 0，0 分，提示 3、手动重排 2；重复开局返回 409 |
| 查询 | `/active` 放在动态 `/{game_id}` 路由之前。倒计时按服务端截止时刻计算，建议正数向上取整，最小为 0 | 没有活动局返回 `{"state":null}`；已知 ID 可查本会话终局。单纯秒数变化不加版本 |
| 提示 | 检查剩余次数，调用 `get_hint`，转换两端坐标。不要把路径中间的拐点作为第二个格子 | 成功才扣一次，棋盘和分数不变，版本 +1 |
| 手动重排 | 检查次数，调用 `shuffle_board`，校验新盘。死局自动重排复用算法，单独处理扣次 | 手动成功才扣一次；自动不扣，附属于本次配对，只提交一次 |
| 放弃、超时 | 终局禁止继续写入，显式放弃不触发救援，不入榜。超时查询返回终局，超时写请求返回冲突 | 第一次终局变更版本 +1，重复查询不再次结算 |
| 排名 | 每个临时会话、每个难度只取最佳通关成绩；剧情扩展获批后再按模式隔离。先筛选再排序，最多 50 项 | 同名不同会话可各有一条；`rank` 从 1 开始，`elapsed_seconds` 为服务端非负整数，无成绩返回空数组 |

建议 B 分开保存会话有效期、对局起止时间和榜单取得时间。对局需要能还原棋盘、道具、版本和结算状态；剧情扩展还需能还原编队与技能计时。榜单只公开排名、昵称、分数、耗时，不返回凭证或内部会话 ID。具体表结构由 B 决定。

### 2.2 一次配对要么全部提交，要么全部撤销

以 `POST /api/games/g_demo/match` 为例。请求体只传下列三项。

```json
{"revision":0,"p1":{"row":0,"col":0},"p2":{"row":0,"col":1}}
```

1. B 校验会话和请求格式，在事务中按会话与 ID 查局，检查服务器时间、终局和版本。拿到的旧盘和版本必须来自同一份状态。请求坐标只能落在盘内，路径拐点才可以在外围。
2. C 执行 `find_path(board, (0,0), (0,1))`。无路径时按下表返回。成功则保留原路径，再调用 `remove_pair`，禁止对输入盘原地改写。
3. C 对新盘执行 `is_cleared`。清空就结束；非空才查 `has_available_move`，死局才执行 `shuffle_board`。若自动修复失败，B 撤销这次移除、计分、步数与能量，返回 409 `SHUFFLE_FAILED`。
4. B 按模式调用 C 的一种计分规则，写回完整状态，并在首次胜利时一并更新成绩。可用带旧版本条件的更新检查并发，未写中则回滚，不能仅靠网页禁用按钮。
5. 提交成功后发响应。即使响应丢失，A 也只读回最新状态。同一版本重复请求不能再扣道具、重复得分或重复发奖。

以下是基础局直连成功的完整 200 响应，原盘左上角两格都是 1。

```json
{
  "matched":true,
  "path":[{"row":0,"col":0},{"row":0,"col":1}],
  "reshuffled":false,
  "state":{
    "game_id":"g_demo","difficulty":"easy","status":"playing","revision":1,
    "score":100,"remaining_seconds":176,"hints_left":3,"shuffles_left":2,
    "board":[[0,0,2,2,3,3],[4,4,5,5,6,6],[2,2,3,3,1,1],
             [5,5,6,6,4,4],[3,3,1,1,2,2],[6,6,4,4,5,5]]
  }
}
```

| 情况 | HTTP 与返回值 | 版本变化 |
| --- | --- | --- |
| 输入行列越界、缺少坐标、坐标类型错误 | 400 `INVALID_INPUT` | 不变 |
| 基础局坐标有效但同点、空格、异类或无法相连 | 200，`matched=false`、`path=null`、`reshuffled=false`，附完整状态 | 不变 |
| 剧情局同点、空格、冰晶锁定 | Mock 返回 409 `TACTIC_REJECTED`。正式如何归类待确认，不计作玩家失误 | 不变 |
| 剧情局两枚不同位置的可点头像无法配对 | 提案返回 200，三个外层字段同基础失败，附扣步或耗盾后的状态 | +1 |
| 已配对且自动修复成功 | 200，`matched=true`、原路径、`reshuffled=true` 和重排后的新盘 | 合计 +1 |
| 最后一对且仍在时限内 | 200，`status=won`，全零盘。即便刚好用完最后一步也先判胜 | 合计 +1 |

### 2.3 失败后 A、B 分别怎么处理

| 现象 | B 返回或排查 | A 当前动作 |
| --- | --- | --- |
| 非法 JSON、难度或坐标 | 400 `INVALID_INPUT`，框架校验错误也统一为 `error.code` 和 `error.message` | 显示原因；在局内尝试重新读取 |
| 会话失效 | 401 `UNAUTHORIZED` | 删除当前环境的会话，回到昵称页 |
| 游戏不存在或属于别人 | 404 `GAME_NOT_FOUND`，不要暴露他人局面 | 进行中丢失对局时从 `/active` 恢复 |
| 两次开局 | 409 `ACTIVE_GAME_EXISTS` | 读取活动局，避免继续创建 |
| 旧版本、已结束、道具耗尽 | 409 `REVISION_CONFLICT`、`GAME_FINISHED`、`NO_HINTS`、`NO_SHUFFLES` | 进行中读详情，按新版本更新界面，不自动重放操作 |
| 服务端异常 | 500 `INTERNAL_ERROR`，保留脱敏日志，响应不含堆栈 | 显示通用错误，局内尝试读回状态，恢复也失败则进入恢复页 |
| 请求超过 10 秒或断网 | 可能已经写入，先查事务结果 | 本地错误 `NETWORK`；局内只读回状态 |
| 响应为 HTML 或空正文 | 核对静态服务是否拦截 /api | 本地 BAD_RESPONSE，检查响应类型 |

<a id="story"></a>

## 3. B 新增接口提案

建议沿用临时会话，经典局请求不变。战术局增加 **两个局内 POST**，创建、查询和动作响应扩展 state。需要服务端校验解锁及强化时，另加进度读取和剧情选项提交。无需单独提交分数、能量、胜负、好感增量或技能参数配置。

| 优先级 | 方法与路径（仍有 /api 前缀） | 请求与响应 |
| --- | --- | --- |
| 必需，扩展 | POST /games | 见下例。省略 mode 仍为经典局。服务端校验三名不同且已解锁的角色，按顺序固定主角、辅助、支援，冻结本局强化与组合 |
| 必需，新增 | POST /games/{id}/skill | revision、type 为 active 或 ultimate、target。按服务端主角确定技能，返回完整 state |
| 必需，新增 | POST /games/{id}/pulse | revision、type 为 pulse。仅推进到期的塔菲领域事件，返回完整 state。未到期或无剩余次数拒绝，不能由客户端指定收益 |
| 必需，扩展 | GET /games/active、GET /games/{id} 和所有局内写操作 | 战术局 state 附 mode、chapter、tactics。match、hint 保留原外层字段。恢复时直接使用当前快照 |
| 进度，新增 | GET /story/progress | 返回 wins、team、affection、choices、progress_revision。当前用 sessionStorage，建议成功开局时顺带保存队伍 |
| 进度，新增 | POST /games/{id}/choice | 仅已通关的本会话剧情局。请求 choice_index、progress_revision。返回 progress 和本次 rewards。同局唯一，不重复发奖 |
| 排名，扩展 | GET /ranking?difficulty=easy&mode=story | 仅返回剧情成绩。响应保留原字段 |

### 3.1 创建剧情局与恢复

Mock剧情版 模拟 `POST /api/games`，章节编号与选项下标均从 0 开始。下例假设玩家已有两胜，能带祥子，主角色素世好感不足 6。新玩家请用 `["anon","tomori","taki"]`。

```json
{"mode":"story","difficulty":"easy","chapter":0,"party":{"ids":["soyo","tomori","sakiko"]}}
```

逐项校验 `mode="story"`、难度、`chapter` 为 0～5 的整数、`party.ids` 恰有三个不同的合法 ID。顺序为主角色、辅助、支援。B 从可信进度判断能否出战，再按开局时的主角好感和全队成员计算强化与组合。后续改队不影响这局。前端不会上传 `upgraded`、`bonuses` 或本机槽位。

以下是与上面请求配套的 **201 完整示例**，其中 `board` 是为联调准备的固定盘。详情和活动局查询沿用这个外层结构；技能、重排和放弃也返回 `{"state":...}`。提示另加顶层 `pair`，配对另加第 2 节的三个字段。不要把战术字段放在 `state` 外。

```json
{
  "server_now_ms":1800000000000,
  "state":{
    "game_id":"g_story_01","mode":"story","chapter":0,"difficulty":"easy",
    "board":[[1,1,2,2,3,3],[4,4,5,5,6,6],[2,2,3,3,1,1],
             [5,5,6,6,4,4],[3,3,1,1,2,2],[6,6,4,4,5,5]],
    "status":"playing","revision":0,"score":0,
    "remaining_seconds":180,"hints_left":3,"shuffles_left":2,
    "tactics":{
      "ids":["soyo","tomori","sakiko"],"upgraded":false,"bonuses":["compute"],
      "steps":26,"manual":0,"last":0,"combo":false,"energy":0,"ultimate":0,"support":0,
      "active_count":0,"ultimate_count":0,"passive":0,"assist":0,
      "cool":{"active":0,"ultimate":0},"free":0,"free_until":0,"shields":0,"rescue":false,
      "echo":0,"chorus":0,"turbo":0,"field":0,"pulses":0,"next_pulse":0,"forecast":[],"note":""
    }
  }
}
```

棋盘数值按 [chapters.js 的 tiles](chapters.js) 排列，**不能按编队或图鉴列表的顺序编号**。头像可以出现在棋盘上，即使尚未解锁为队员。

| 棋盘值 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ID | 空格 | tomori | anon | taki | rana | soyo | taffy | sakiko | anon_doll |

### 3.2 技能和领域事件

Mock剧情版 模拟 `POST /api/games/{id}/skill`。B 用已保存的 `ids[0]` 决定技能，不能让请求指定任意角色。下列为独立示例，版本以每局最后收到的快照为准。

| 场景 | 请求体 | 成功后检查 |
| --- | --- | --- |
| 爱音主动 | `{"revision":3,"type":"active","target":{}}` | `free=1`，`free_until=null` 表示用掉为止，失败配对不消耗免费次数 |
| 素世终极 | `{"revision":10,"type":"ultimate","target":{"top":0,"left":1,"bottom":2,"right":3}}` | 只变动第 1～3 行、第 2～4 列内的非空格，区域外逐格相同 |
| 祥子辅助储能 | `{"revision":5,"type":"active","target":"support"}` | 主能量扣费，辅助槽获得储能，后续成功配对再转入终极值 |
| 塔菲终极 | `{"revision":9,"type":"ultimate","target":{}}` | 记录 `pulses=3` 和首个触发时刻，不能一次性兑现三次奖励 |

素世将第三行右移一格，页面显示从 1 开始，发包从 0 开始。

```json
{"revision":7,"type":"active","target":{"axis":"row","index":2}}
```

塔菲推进到期事件走 `POST /api/games/{id}/pulse`。前端传入的 `target` 为 `undefined`，序列化后省略。

```json
{"revision":10,"type":"pulse"}
```

- 无目标技能在页面传 `target: {}`。祥子主动传字符串 `"leader"` 或 `"support"`。素世主动的 `axis` 为 `row` 或 `col`，终极矩形包含两端。取消选区不发请求。
- 建议越界、反向矩形和未知类型返回 400。冷却中、能量不足、次数用完或必须换位却无法安全换位时，返回 409 `TACTIC_REJECTED`。拒绝时不扣费、不增加版本。过期版本优先按现有冲突处理。乐奈终极和塔菲领域的无换位例外见 4.5。

<a id="mapping"></a>

### 3.3 快照字段与前端映射

| HTTP 字段 | 类型、单位及含义 | 前端读取位置 |
| --- | --- | --- |
| `state.tactics.ids / upgraded / bonuses` | 三个 ID 的有序数组、主角强化布尔值、组合 ID 数组。无组合用空数组 | [skills.js](skills.js) 合并本局状态，[party.js](party.js) 展示技能 |
| `steps / manual / passive / assist` | 剩余步数、成功配对数、辅助触发数、支援已用数，均为非负整数。最后一项只能是 0 或 1 | 剩余支援次数为 `1 - assist` |
| `energy / ultimate / support` | 主动 0～100、终极 0～60、辅助储能 0～30，三个独立整数 | 不要拿辅助储能代替支援次数 |
| `active_count / ultimate_count` | 两类已用次数，按本局累计 | 拟转为 `activeCount / ultimateCount` |
| `cool.active / cool.ultimate` | 各自冷却结束的时间戳，不是剩余秒数 | [skill-rules.js](skill-rules.js) 做按钮提示，B 仍需复核 |
| `free / free_until / shields / rescue` | 免费次数、截止时间、失误保护数、救援是否待触发 | `free_until` 拟转为 `freeUntil`；无有效免费操作传 0 |
| `last / combo / echo / chorus / turbo` | 上次成功配对时刻、是否连击、共鸣结束、双倍分结束、加速结束 | `combo` 为布尔值，其他为毫秒时间戳 |
| `field / pulses / next_pulse` | 领域结束时刻、剩余触发次数、下次触发时刻 | `next_pulse` 拟转为 `nextPulse`，是否补算同时看次数和到期时间 |
| `forecast / note` | 路径数组和展示文本。无预测用 `[]`，无文案用空字符串 | `forecast[0]` 是一整条路径，不是一个坐标；不要从文案推断收益 |

例如一条绕上边界的预测可表示为下列结构。这里是字段片段，端点必须是当前棋盘的同类头像。

```json
{
  "forecast":[[{"row":0,"col":0},{"row":-1,"col":0},{"row":-1,"col":2},{"row":0,"col":2}]]
}
```

- 下表中的转换只描述未来接入方案，目前 Mock 直接使用视图字段。
- manual、passive、assist 分别是累计成功手动配对数、被动触发数、支援已用次数。支援每局一次。forecast 是路径数组，每条路径为 Coordinate[]。note 只展示，不作为判定依据。
- last 为上次成功配对时间，cool 各值、echo、chorus、turbo、field、free_until、next_pulse 为服务端 Unix 毫秒时间，0 为未激活。建议响应补 server_now_ms 供 A 校正显示。建议单次免费用 free=1 且 free_until=null 表示持续到使用，A 转换为本局常驻。禁止信任浏览器时间。
- 到期结算与技能、配对必须串行。塔菲按 4 秒间隔最多 3 次，断线补算未处理的到期次数，已处理的不得再算。建议 B 用同一函数处理恢复与 pulse，跨多个间隔只提交一次版本。A 在恢复后清除旧预测并用返回快照重绘。
- 剧情局合法坐标但配对失败时仍可能扣步、消耗护盾、重置连击、触发支援，因此返回 200 和新 state，**revision 加一**。这与经典规则不同，须在 Issue 中单独批准。先完成最后一对则胜利，未清盘再判步数和时间，玩偶救援每局至多一次。
- 通关时 B 对每位上阵角色好感 +2，记录 wins。选项使回复角色 +1。好感 3 开支线，6 强化主角。奖励和选择均按 game_id 去重。当前 [skills.js](skills.js) 在浏览器结算，接入后 A 必须停用本地重复加奖，并用服务端结果替换缓存。未做跨设备账号。

**以下 HTTP 字段与时钟校正仅为未来提案。** 当前没有正式剧情字段转换，Mock 在本机生成时间。

| 待确认的 HTTP 字段 | 当前视图属性 | 需要 A 做的转换 |
| --- | --- | --- |
| `state.next_shuffle_ms / freeze_until_ms / shuffle_count` | `nextShuffle / freezeUntil / shuffleCount` | 前两个按服务器时差校正，最后一项为计数。`interval` 单位秒 |
| `state.tactics.combo_until_ms / fever_until_ms / best_chain` | `comboUntil / feverUntil / bestChain` | 校正两个时间戳，保留连击数。`chain`、`perfect` 原名 |
| `state.mist_until_ms / hint_lock` | `mistUntil / hintLock` | 校正雾消失时间，提示保护使用路径坐标 |
| `state.report.criteria.no_props` | `report.criteria.noProps` | 只转换布尔字段，不重新评定等级 |
| `state.elapsed` | `elapsed` | 已可直接显示服务端耗时秒数；玩偶救援会延时，不能仅用原限时减剩时推断实际用时 |

### 3.4 进度和选项接口，尚未接入 Fetch

当前本机槽位可以跨临时会话保留队伍与好感，正式会话按 Token 隔离。**新登录后本机已经解锁祥子，服务端却可能仍是零胜。** 需要在开局前统一进度来源。建议正式模式登录后先读进度，服务端决定可用队伍，本机槽位继续用于演示和展示。任何情况下都不能按同名昵称找回他人的进度。

建议 `GET /api/story/progress` 返回如下数据。这里使用一次通关、尚未选择第一章回复的例子。数组按章节记录，未选用 `null`。未出现的角色好感按 0 处理。

```json
{"wins":1,"team":["anon","tomori","taki"],"affection":{"anon":2,"tomori":2,"taki":2},
 "choices":[null,null,null,null,null,null],"progress_revision":1}
```

建议 `POST /api/games/g_won_01/choice` 提交第一章第一项。服务端按该局保存的章节查表确定回复者，不接受客户端指定好感增量。

```json
{"choice_index":0,"progress_revision":1}
```

建议成功返回如下数据。这里的 `rewards` 仅包含选择新增的奖励，通关加成已经在上一步记账。

```json
{"progress":{"wins":1,"team":["anon","tomori","taki"],"affection":{"anon":2,"tomori":3,"taki":2},
 "choices":[0,null,null,null,null,null],"progress_revision":2},
 "rewards":{"affection":{"tomori":1}}}
```

| chapter | 章节 | choice_index = 0 | choice_index = 1 |
| --- | --- | --- | --- |
| 0 | 窗边的信封 | tomori | anon |
| 1 | 迟到的合照 | soyo | taki |
| 2 | 寄给明天 | rana | taffy |
| 3 | 没写地址的信 | sakiko | anon_doll |
| 4 | 半拍的空白 | taki | anon |
| 5 | 灯熄之前 | tomori | soyo |

- `revision` 保护一局游戏，`progress_revision` 保护会话进度，两者不能混用。建议 B 在首次通关的同一事务内更新胜场、三人好感和进度版本；选择成功后只更新选择、回复者好感和进度版本。
- 同一个 `game_id` 的通关和选项分别只能发一次奖励。建议重复选择同一项返回已保存进度、空增量；已选后改选或进度版本过期返回 409，A 重读进度。选项尚未提交就刷新时，需要能找回待选择的局 ID，具体字段见待确认事项。
- 当前 A 的 [skills.js](skills.js) 用 `settle` 和 `answer` 本地加奖，[story.js](story.js) 管理对话分支。切换正式进度后，A 要用服务端值覆盖缓存，不在服务器结果上再次累加。主线选择表不适用于角色专场和信箱。
- 恢复旧局还要检查队伍顺序。[party.js](party.js) 目前从本机 `team()` 读取技能名称和目标表单。若它与服务端 `state.tactics.ids` 不一致，A 需先按本局快照恢复队伍再开放操作，防止界面显示素世却实际释放另一位主角的技能。

<a id="engine"></a>

## 4. C 的引擎交付与扩展提案

### 4.1 基础模块，先让 B 能导入

B 从 `backend.engine` 导入，C 在 `backend/engine/__init__.py` 导出。类型和签名以根目录第 6 节为准。棋盘为 `list[list[int]]`，位置为 `tuple[int,int]`，路径为位置列表。以下函数都不改输入，不依赖数据库或网络。

| 基础函数 | C 交给 B 的结果 | 边界处理 |
| --- | --- | --- |
| `generate_board(rows, cols, tile_types, *, seed=None)` | 满盘，每种图案偶数个，存在完整消除序列 | 非法尺寸、奇数格或不合法种类数抛 `ValueError`；只找到第一对不足以证明整盘可解 |
| `find_path(board, p1, p2)` | 从 p1 到 p2 的端点和拐点，先最小化转弯数，同转弯数任选 | 无效点、空格、异类、同点、无解返回 `None`；注意 Python 的负下标不能拿来读外围 |
| `remove_pair(board, p1, p2)` | 新盘仅两格归零，各行独立 | 不可消除抛 `ValueError` |
| `get_hint(board)` | 一对可连端点 `(p1, p2)` | 找不到返回 `None`，不在引擎里扣提示次数 |
| `has_available_move(board)` | 是否至少存在一对 | 空盘也返回假，B 必须先判清盘 |
| `shuffle_board(board, *, seed=None)` | 空格位置不动，图案计数不变，非空盘至少有一对可连 | 随机尝试设上限，必要时确定性补救，仍失败抛 `ValueError` |
| `calculate_score(current_score)` | 成功一次返回原分 +100 | 失败、提示、重排都不调用 |
| `is_cleared(board)` | 所有格为 0 才返回真 | 与“暂时无路可走”分开判断 |

建议生成时保留一条可重放的消除顺序用于 C 自测，逐对验证最终清空，不把答案发给浏览器。同版本、相同输入和种子应能复现；Python 与 JS 的随机序列不要求逐格相同。

### 4.2 固定棋盘用例

以下小盘只供引擎单测，不用于正式创建接口。坐标均为 `(行,列)`。同转弯数有多解时校验合法性与转弯数，不锁死某一条路径。

| 编号 | 棋盘 | 输入 | 预期 |
| --- | --- | --- | --- |
| C01 | `[[1,0,1],[2,0,2],[0,0,0]]` | (0,0) → (0,2) | 直连，只返回两个端点 |
| C02 | `[[1,0],[0,1]]` | (0,0) → (1,1) | 一拐，经 (0,1) 或 (1,0) |
| C03 | `[[2,2,2,2],[1,0,2,2],[2,0,0,1],[2,2,2,0]]` | (1,0) → (2,3) | 两拐，经 (1,1)、(2,1) |
| C04 | `[[1,2,1],[3,2,3],[0,0,0]]` | (0,0) → (0,2) | 绕上方，经 (−1,0)、(−1,2)，不要给棋盘增加一行 |
| C05 | `[[1,2],[2,1]]` | (0,0) → (1,1) | 至少三拐，返回 `None`。整盘死局，提示为空，重排后必须有路 |
| C06 | `[[1,1],[0,0]]` | 移除 (0,0)、(0,1) | 返回全零新盘，原盘不变，清盘为真，不自动重排 |
| C07 | `[[1,1],[0,0]]` | 分别测试同点、空位、行 −1、列 2 | 查询路径为 `None`，移除抛 `ValueError`，不能改原盘 |

### 4.3 棋盘技能，新增函数待确认

保留第 6 节八个入口 generate_board、find_path、remove_pair、get_hint、has_available_move、shuffle_board、calculate_score、is_cleared。以下是建议新增的纯函数签名，名称可在 Issue 中协商。B 传入已校验的数据与服务器随机种子，C 不读数据库、HTTP、会话或系统时钟。

```python
def predict_paths(board: Board, count: int) -> list[Path]: ...
def rotate_line(board: Board, axis: str, index: int) -> Board: ...
def shuffle_region(board: Board, top: int, left: int, bottom: int, right: int, *, seed: int | None = None) -> Board: ...
def swap_random_pairs(board: Board, max_pairs: int, *, seed: int | None = None) -> Board: ...
def story_score(current_score: int, *, doubled: bool, free_bonus: bool) -> int: ...
```

- 预测在副本上逐对移除，优先转弯少、再选距离短的合法路径，最多返回 count 条。走法偏离或重排后清空预测。预测不扣道具、不修改原盘、不直接消除。
- 行向右、列向下循环一格，空位一起移动。矩形只打乱范围内非空格。随机交换只选非空、不同图案、不重复使用的格子。各操作返回独立新棋盘，尺寸和图案计数不变，非空盘仍有合法配对。无变化或不可行抛 ValueError，B 转业务冲突。领域事件无可换位时按已触发处理并在 note 说明。
- 剧情分数仅成功配对加 100，共鸣终极期间的连击加 200，免费配对组合另加 30。不要再调用经典 calculate_score 重复加分。自动重排后返回原消除路径及重排后的完整 state。

建议增加以下不变量测试，覆盖正常使用、不能发动和引擎异常三种结果。

| 操作 | 固定输入或检查方式 | 成功或拒绝条件 |
| --- | --- | --- |
| 横移、纵移 | 行 `[1,0,2,3]` 右移得到 `[3,1,0,2]`，列同理向下 | 只有指定行列变化，0 也跟着移动；整行同值不扣费 |
| 区域洗牌 | 对照操作前后矩形内的频次表和空位集合，逐格比较矩形外 | 同一格、全同图案等无变化目标不扣费；反向或越界先由 B 拒绝 |
| 随机换位 | 根据前后差异检查参与位置，单次每个位置最多用一次 | 不超过 `2 × max_pairs` 个位置，不交换空格或相同图案，返回盘仍可操作 |
| 预测 | 每条路径在上条移除后的副本上验证，取首尾两点执行移除 | 不能把未来三对都当成当前就可点。玩家偏离预测或换盘即失效 |
| 定时保护 | 将首选格、提示端点和素世区域求并集，保留其位置和值 | 保护约束下无可行换位就保留原盘，不能强行解锁受保护格 |

基础 `shuffle_board` 没有保护集合参数，`get_hint` 也没有冰晶参数。要支持这些规则，建议另议扩展函数或包装层，不直接修改第 6 节签名。上面的 `story_score` 只覆盖初版双倍和免费奖励，文末 FEVER 另加 50 的归属也要明确，避免 B 和 C 各加一次。

### 4.4 当前 Mock 的角色规则，供 B、C 对照

简单 6×6、180 秒、26 步，普通 8×8、240 秒、44 步。主动消耗 30，终极消耗 60，强化各减 5。普通配对主能量 +10、终极 +6，连击额外 +4、终极改为 +8，上限分别为 100、60。连击窗口 4.5 秒。B 负责限次、状态、计时和事务，C 负责路径、换位和计分。所有触发条件、冷却与上限见 [characters.js](characters.js)、[skill-rules.js](skill-rules.js) 和 [mock-tactics.js](mock-tactics.js)。

| ID | 主动 / 终极 | 被动 / 一次性支援 |
| --- | --- | --- |
| anon | 下次成功配对免费 / 15 秒内两次免费 | 连击 +5 能量 / 第三对 +18 能量 |
| tomori | 18 秒内窗口变 9 秒且连击 +6 能量 / 18 秒连击双倍分 | 每对 +2 能量 / 半盘 +20 终极 |
| taki | 标记最优一对 / 预测三对 | 每两对 +6 终极 / 首对 +15 能量 |
| soyo | 行列轮转 / 矩形重排 | 每对 +3 终极 / 首次失误 +16 能量 |
| rana | 至多三组交换，30% 加一步 / 随机换位，50% 加三步否则加两盾 | 每两对 +4 能量 / 首次主动 +20 终极 |
| taffy | 至多两组换位，30% 加盾 / 三次领域，各换一组，40% 加一步 | 连击 +5 终极 / 剩四分之一 +30 能量 |
| sakiko | 补扣费后缺口的 60% 或辅助储能最多 30，每对转至多 10 终极 / 20 秒充能 +50% | 每两对 +7 能量 / 首次连击 +18 终极 |
| anon_doll | 一次失误免扣步 / 首次耗尽时加 15 秒及 3 步 | 每两对 +3 终极 / 第三对 +24 终极 |

队伍不分位置计算组合，每项最多一次。爱音与灯连击 +3 能量，爱音与素世免费配对 +30 分，灯与立希窗口 +1.5 秒且提示多一对，丰川祥子在队时充能 +20%，爱音与玩偶开局一盾，塔菲与乐奈随机奖励概率加 20 个百分点。默认解锁 anon、tomori、taki、soyo，1 胜解锁 rana、taffy，2 胜解锁 sakiko、anon_doll。

### 4.5 每局上限、冷却和组合

每格数字为「最多次数 / 两次发动之间的冷却秒数」。主动与终极独立计数，冷却从成功发动时开始，失败或取消不扣次数。被动可多次触发，支援在整局最多一次。

| 主角色 ID | 主动 | 终极 | 需要额外校验 |
| --- | --- | --- | --- |
| anon | 2 / 8 | 1 / 8 | 有未过期的免费操作时两种技能都不可叠加 |
| tomori | 3 / 8 | 1 / 8 | 连击间隔严格小于窗口；终极只翻倍连击基础分 |
| taki | 4 / 4 | 2 / 8 | 路径不足时给实际可预测的条数，零条拒绝；不扣普通提示 |
| soyo | 4 / 4 | 2 / 8 | 先验证换盘安全，再提交费用和一次性保护范围 |
| rana | 3 / 8 | 2 / 8 | 主动无安全换位拒绝；Mock 终极即使无换位也抽取步数或护盾 |
| taffy | 3 / 8 | 1 / 8 | 主动无安全换位拒绝；领域按到期次数结算，不能靠反复请求抽奖 |
| sakiko | 2 / 12 | 1 / 8 | 主角无正收益时拒绝该目标，辅助尚有储能时不能再填 |
| anon_doll | 2 / 8 | 1 / 8 | 已有盾不能再开主动。终极先挂救援，触发后清除，不因放弃生效 |

组合 ID 与效果必须一起保存。`duet` 为爱音＋灯，`flash` 为爱音＋素世，`beat` 为灯＋立希，`compute` 为祥子，`hug` 为爱音＋玩偶，`luck` 为塔菲＋乐奈。组合只取决于是否在队，实际收益还要满足触发条件。例如爱音在辅助位时，即使有 `flash`，也不会自动获得免费配对。

### 4.6 可以逐笔对账的例子

以下以 [mock-tactics.js](mock-tactics.js) 和 [challenge.js](challenge.js) 为准，用于讨论数值和写测试。取整按每一笔非负奖励四舍五入，Python 可用整数百分比 `(amount * rate_percent + 50) // 100` 模拟，避免直接用 `round` 在恰好 .5 时出现差异。倍率为 100%，有 `compute` 加 20 个百分点，`turbo` 生效再加 50 个百分点。分别限制主动与终极上限。

**样例一 · 从零到第一次免费配对**　简单局，队伍 `anon / tomori / taki`，未强化，组合 `duet`、`beat`。每对间隔 2 秒，未触发 1 秒内完美奖励。以下没有定时事件插入。

| 动作 | 主能量计算 | 终极值 | 剩余步数 | 分数 | revision |
| --- | --- | --- | --- | --- | --- |
| 开局 | 0 | 0 | 26 | 0 | 0 |
| 首对成功 | 10 基础 + 2 灯被动 + 15 立希支援 = 27 | 6 | 25 | 100 | 1 |
| 第二对成功 | 27 + 10 + 4 连击 + 3 组合 + 2 被动 = 46 | 14 | 24 | 200 | 2 |
| 爱音主动 | 46 − 30 = 16，免费次数 1 | 14 | 24 | 200 | 3 |
| 第三对成功 | 16 + 19 = 35，免费次数归零 | 22 | 24 | 300 | 4 |

最后应有 `manual=3`、`passive=3`、`assist=1`、`active_count=1`。把上一步的技能请求原样再发一次，应得到 409，所有数值保持。

**样例二 · 祥子充能**　发动前主能量 40、费用 30。补充值为 `ceil((100 - 40 + 30) × 0.6) = 54`。选主角得到 `40 - 30 + 54 = 64`；选辅助则主能量剩 10，储能 30。两种结果二选一，补充值本身不再乘加速倍率。辅助每次成功配对扣最多 10 储能，转入终极值时再按充能倍率处理。

**样例三 · 塔菲断线恢复**　假设在第 0 秒开领域，第 9 秒第一次推进，处理第 4、8 秒两次机会，剩 1 次，下次在第 12 秒。立即重复不能再触发。跨第 12 秒恢复时只结算最后一次。Mock 在 `pulse` 中合并处理，正式恢复是否在 GET 时补算需团队确认；并发路径必须共用一个已处理进度。

**样例四 · 玩偶救援**　最后一步清盘直接获胜；最后一步未清盘且已挂救援时增加 3 步，截止时间在原值上加 15 秒。若恢复时连延长期都已过去，仍判失败。重复读取不能再增加时间。

<a id="test"></a>

## 5. 一起验收

**本次前端复测**　在仓库根目录执行 `node --test frontend/*.test.mjs`，40 项通过。Windows 根目录启动器返回 HTTP 200。Edge 已检查 390 和 1366 像素宽度下的版本水印。后端+Mock剧情版使用测试响应走通登录、编队、提示、配对、技能、重排、续局、结算和章节选项。真实 FastAPI、SQLite 和 Python 引擎联调仍待完成。

### 5.1 B 启动本机测试服务后，先跑一局

以下脚本用 Node.js 24 自带的 Fetch 连接 B 的测试服务。保持 story = false。只有未来扩展获批且服务端实现后才可单独测试 story = true。脚本创建测试局、提示、检查版本冲突、配对、放弃并退出。

```powershell
@'
import assert from 'node:assert/strict';
const story = false;
const base = 'http://127.0.0.1:8000/api';
let token;
async function call(method, path, body, expected = 200, auth = true) {
  const headers = {};
  if (auth) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, {
    method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10000)
  });
  assert.equal(res.status, expected, method + ' ' + path + ' HTTP ' + res.status);
  return res.json();
}
token = (await call('POST', '/login', {nickname:'BC-check'}, 200, false)).token;
assert.ok(token);
try {
  const ids = ['anon','tomori','taki'];
  const body = {difficulty:'easy'};
  if (story) Object.assign(body, {mode:'story', chapter:0, party:{ids}});
  const {state:s} = await call('POST', '/games', body, 201);
  assert.equal(s.board.length, 6);
  assert.ok(s.board.every(row => row.length === 6));
  assert.equal(s.revision, 0);
  if (story) assert.deepEqual(s.tactics.ids, ids);
  const path = '/games/' + encodeURIComponent(s.game_id);
  const active = await call('GET', '/games/active');
  assert.equal(active.state.game_id, s.game_id);
  const hint = await call('POST', path + '/hint', {revision:s.revision});
  assert.equal(hint.state.hints_left, 2);
  assert.equal(hint.state.revision, 1);
  const stale = await call('POST', path + '/shuffle', {revision:s.revision}, 409);
  assert.equal(stale.error.code, 'REVISION_CONFLICT');
  const [p1,p2] = hint.pair;
  const hit = await call('POST', path + '/match', {revision:hint.state.revision,p1,p2});
  assert.equal(hit.matched, true);
  assert.ok(hit.path.length >= 2 && hit.path.length <= 4);
  assert.equal(hit.state.score, 100);
  assert.equal(hit.state.revision, 2);
  assert.equal(hit.state.shuffles_left, 2);
  for (const p of [p1,p2]) assert.equal(hit.state.board[p.row][p.col], 0);
  const end = await call('POST', path + '/abandon', {revision:hit.state.revision});
  assert.equal(end.state.status, 'lost');
  assert.equal((await call('GET', '/games/active')).state, null);
} finally {
  await call('POST', '/logout');
}
await call('GET', '/games/active', undefined, 401);
console.log(story ? 'PASS story' : 'PASS basic');
'@ | node --input-type=module
```

基础联调预期为 `PASS basic`。若出现 405 或 HTML，请核对端口和静态路由。

### 5.2 交叉验收清单

| 编号 | 执行人和操作 | 通过标准 |
| --- | --- | --- |
| B01 | B 用同名会话甲、乙，乙读取和修改甲的局 | 两次都是 404，甲的状态未改变。甲退出后用旧 Token 访问为 401 |
| B02 | B 对同一版本并发发两次合法配对，再测可释放的技能与配对并发 | 每组只提交一笔，另一笔 409；查库后版本只 +1，不能既扣能量又消除 |
| B03 | B 在最后一对前模拟响应丢失，重复提交并刷新 | 一条最佳成绩，一次通关奖励，重读终局无新增奖励 |
| B04 | B 在简单、普通、不同模式各准备同名玩家、平分同耗时成绩和失败记录 | 按模式和难度隔离，失败不入榜，排序四个键与第 2 节一致，最多 50 条 |
| BC01 | C 跑 C01～C07，B 让自动重排在测试中抛出异常 | 409 `SHUFFLE_FAILED`，旧盘、分数、道具、能量、步数、版本保持 |
| BC02 | B 固定时钟，C 提供可移位和不可移位的盘，按第 4 节逐个更换八名主角 | 数值、角色限次、冷却与预测正确。失败不收费，计数不变，换位前后图案总量相同 |
| BC03 | B 模拟定时重排过期多个周期、塔菲跨两个周期、玩偶耗尽最后一步 | 普通重排只同步一次，塔菲补两次机会，救援只生效一次，清盘优先 |
| AB01 | A 不带 Mock 参数，登录、配对、刷新、暂停到超时 | 网络面板可见真实 HTTP；恢复同一局，超时不能继续，昵称按纯文本显示 |
| AB02 | A 断网后恢复、重进结算、重复提交同一选项，再换设备或会话 | 不重放写入，不重复加好感，不按昵称读取其他会话存档 |
| D01 | D 用干净环境按 B 的启动说明复测 | 保留分支、提交、运行命令、用例号、结果和未通过项；另行核对角色图与配音的公开分发授权 |

报错时可复制这段记录。不要粘贴整个请求头、Cookie、Token 或真实数据库。

```text
用例编号 / 负责人 / 前后端提交号 =
环境（Mock 或真实 HTTP）/ 模式 / 难度 / 章节 / 三人 ID =
动作前 revision / 剩余时间 / 步数 / 能量 =
请求方法、路径、脱敏 JSON =
实际 HTTP 状态 / error.code / 返回 revision =
预期与实际差异 / 复现步骤 / 固定种子或棋盘 =
```

<a id="decisions"></a>

### 5.3 建议在 Issue 先确认的事项

| 顺序 | 需要决定什么 | 未决定时的影响 |
| --- | --- | --- |
| 1 · A/B/C/D | 是否在未来单独支持剧情 HTTP | 当前正式服务只接基础局，正式版技能效果只在本机生效 |
| 2 · B/C/D | 明确剧情失误是否扣步加版本、无效端点的错误码、双倍分与 FEVER 分工 | 同一动作可能出现不同分数或版本，下一次请求冲突 |
| 3 · A/B/D | 采用会话进度还是本机进度，选项去重、待选局 ID、存档切换和本机奖励如何处理 | 本机已解锁的编队可能被服务端拒绝，断线后奖励可能重复 |
| 4 · A/B/C | 定时重排由查询同步还是新增带版本的 POST，哪些操作可携带首选格；与领域、超时同时到期时的顺序 | 当前真实 GET 不传首选格，不能承诺保留选中头像 |
| 5 · A/B/C/D | 确定扩展字段、难度、挑战入榜范围及迁移时间，再同步正式契约和两端代码 | `hard`、障碍、每日挑战等继续在 Mock 验证；不开放正式调试接口 |

前端测试覆盖模拟规则、序列化和本机存档。只有 B 的真实服务接上 C 的 Python 模块后，才能确认事务、时钟、持久化与跨会话隔离。

## 6. 可选扩展，基础和剧情联调后再接

### 6.1 定时重排与纪念册

以下行为已在前端 Mock 中验证。正式 HTTP 契约暂未增加参数。A 只展示返回的棋盘和成绩，由 B、C 协商接入后启用服务端能力。

| 责任方 | 需要同步的行为 |
| --- | --- |
| B | 视图使用 interval（秒）、nextShuffle、freezeUntil（Unix 毫秒）、shuffleCount、freezes、lock，HTTP 名称见 3.3。到点后推进到未来第一个周期，标签页切回只重排一次。成功移动只保留仍受保护的提示路径，增加 revision。 |
| A、B | Mock 只在定时同步时用 options.pin 传递首选格 {row,col}，正式请求不发送此字段。建议约定带 revision 的定时重排 POST，支持一个可选非空格 pin，重复请求不重排。 |
| C | 保留所有空位、首选格和一次性保护区，对其余非空格洗牌。检查数量、实际变化和至少一条合法路径。无解则保留原盘。仅余一种图案可结束重排。手动重排仍消耗道具。 |
| B、C | 每连续配对 5 次延迟 3 秒，失误或连击超时从头累计。立希主动、终极延迟 2、5 秒，祥子延迟 3、6 秒。累计冻结剩余不超过 9 秒，不延长关卡时间。素世下次定时重排保护 axis/index 或 top/left/bottom/right（含边界）。 |
| B | 结算返回 report，包含 rank、best、misses、props、freezes。剩时至少 30%、至少 55%、零道具、零失误、最高连击至少 5 各得一项。通关满足 0～1、2、3、4、5 项分别评 B、A、S、SS、SSS。失败无评级。评级不参与排行计分。 |

本地存档新增可选 collection。角色 ID 对应两个选项的位掩码，收齐并达到好感 3 可听隐藏台词。endings 保存三封来信的位掩码，perfect 记录 SSS，title 记录主页称号序号。旧档缺项按未解锁处理。角色挑战只写收藏，不覆盖主线章节。开发者进度与普通存档隔离。连线实验室展示 C 教学片段，未调用 C 同学的真实引擎。

### 6.2 连击、障碍与信箱

本版只扩展 Mock，未向正式接口静默增加字段。正式服仍使用现有协议，以下字段须由项目组确认后再接入。各时间戳均取服务端 Unix 毫秒。A 仅渲染确认后的状态、进度条与动画。

| 操作 | B 后端与 C 引擎的协作内容 |
| --- | --- |
| 创建对局 | 建议在现有创建请求协商 challenge.kind，增加 training、ice、mist、boss。首领沿用 chapter 0～5。训练无倒计时、步数限制或自动重排，不入榜，不结算好感与通关奖励。其他特殊关也不入主线榜。 |
| 配对 | 服务端按两次有效配对间隔判定，≤1000 ms 额外获得 5 点基础能量，受队伍倍率与上限限制。失败清空连击。tactics 返回 perfect、last、comboUntil、chain、feverUntil。每 10 连后 6 秒内每对额外 50 分，触发当对不追溯加分。重排冻结覆盖 FEVER 时段，与本次五连奖励取较大值，累计不超过 9 秒。 |
| 提示与重排 | hintLock 保存推荐路径，下一次定时重排固定两个端点并保留空位，之后消耗保护。配对成功、主动洗牌或使预测失效的换位提前结束保护。 |
| 冰晶 | ice 为行优先的一维索引数组，位置锁定。禁止选择冰晶，提示与预测跳过这些端点。成功消除时融化上下左右的相邻冰晶。移动后移除空位上的冰晶，若没有可行配对则逐个融化，直至有解。不改变基础连线算法。 |
| 迷雾与首领 | mist 为展示层遮挡索引，mistUntil 到期自动显现，仍可点选。迷雾关开盘和重排后持续 1200 ms。首领结合两种规则，初始冰晶 3 + chapter，遮挡最多 2 + chapter，持续 800 + 120 × chapter ms。 |
| 读档与恢复 | active 和详情返回相同可选字段。恢复按实际时间处理，不重放奖励。所有写入校验 revision，并以现有 409 同步流程恢复。 |

放学信箱与纪念卡按本机槽位存入 mailbox。角色键的值 1 为待回复，2、3 为两个已选回答，每人仅首次回复好感 +1。failures 为连续失败数，cards 为已收录的月日。生日偏好和音量保存在设备上，不含在导出档案内。存档管理可手工备份，导入前自动备份，恢复时交换当前与备份。将来如需云端同步，建议增加存档版本条件写入和按角色去重的回复接口，服务端校验解锁与奖励。

答辩入口为「算法演示 → 一键答辩演示」。仅固定样例执行搜索，最近配对展示返回的路径。时间包含记录动画帧的成本，队列估算仅按每项四个 32 位整数计算，不包含 JS 对象、路径和 DOM。排序比较使用同一组成绩，按分数降序、同分用时升序统计相邻冒泡和直接插入的实际比较及数组写入次数。

### 6.3 每日挑战与评级明细

每日挑战沿用 UTC 日期，开局、定时重排、手动重排、技能换位和随机奖励分别维护随机序列。Mock 将游标存入 challenge.cursors 以恢复本局。同日、相同操作顺序、选区和触发时机下能重放同样的布局。正式服建议将游标保存在服务端，忽略客户端传入的游标和日期。

通关以服务端状态为准，目标是清空全部头像。界面根据剩余非空格数量展示配对进度。评分报告可附 criteria 布尔字段 time30、time55、noProps、clean、chain，顺序对应剩时至少 30%、至少 55%、无手动道具、零失误和至少五连。前端仅展示服务端返回的等级与明细，未返回明细时只展示摘要。
