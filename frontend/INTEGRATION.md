# 连连看前端对接说明（B 后端、C 引擎）

前端分支 `feat/frontend-layout`，基线 `main@8d18bae`。请先按 [AGENTS.md 第 4～6 节](../AGENTS.md) 联通经典局。下文标为「提案」的内容仅供 A、B、C、D 在 Issue 中确认，尚未合入公共契约。确认后通过 PR 更新契约和各端实现。当前前端只在 Mock 下运行战术规则，没有实现 FastAPI 服务或 Python 引擎。

## 1. 先跑起来

在仓库根目录执行：

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
node --test frontend/tactics.test.mjs
```

- 静态演示打开 [剧情或经典 Mock](http://127.0.0.1:8000/?mock=1)。首次登录后选三人、确认、跳过对话即可开局。默认主角色爱音，通关一次解锁乐奈、塔菲，两次解锁 DeepSeek、爱音玩偶。
- 联调时停掉静态服务器，由 B 在同一源提供前端和 API。打开 [正式接口入口](http://127.0.0.1:8000/)，先选经典模式。静态目录不要拦截 /api 路由。音频、图片、JS 和 CSS 按原路径返回，保留中文、空格和全角符号，支持 MP3、WAV 与 JSON。429 条配音在 [语音索引](audio/voices/manifest.json)，无需部署 GPT-SoVITS 或新增语音接口。
- [api.js](api.js) 当前正式请求仅发送第 2 节字段。`options.party` 只在内存中传给 [mock.js](mock.js)，不会随 Fetch 发出。正式模式 `api.tactics === null`。即使界面能进剧情，也不能据此认定战术功能已联通。
- [mock-board.js](mock-board.js) 和 [mock-tactics.js](mock-tactics.js) 仅用来演示预期效果。经典 Mock 使用固定棋局，不可作为正式路径判定或排行榜的真值来源。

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

错误示例 `{"error":{"code":"REVISION_CONFLICT","message":"游戏状态已更新，请刷新"}}`。400 INVALID_INPUT，401 UNAUTHORIZED（A 清会话），404 GAME_NOT_FOUND（含越权），409 业务冲突，500 INTERNAL_ERROR。已有 409 错误码以第 5 节为准。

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
| 排名，扩展 | GET /ranking?difficulty=easy&mode=story | 建议分榜，默认 classic。剧情计分含加成，不能直接混入经典榜。响应保留原字段 |

创建剧情局示例，章节编号与选项下标均从 0 开始：

```json
{"mode":"story","difficulty":"easy","chapter":0,"party":{"ids":["soyo","tomori","deepseek"]}}
```

素世将第三行右移一格：

```json
{"revision":7,"type":"active","target":{"axis":"row","index":2}}
```

塔菲推进到期事件：

```json
{"revision":8,"type":"pulse"}
```

技能无目标时 target 传空对象。DeepSeek 主动传字符串 `"leader"` 或 `"support"`。素世主动 axis 为 row / col，index 从 0 开始。终极传 `{"top":0,"left":1,"bottom":2,"right":3}`，边界包含两端。取消选区不发请求。越界、反向矩形和未知类型返回 400。冷却、能量、次数、无变化、无安全走法等返回 409 TACTIC_REJECTED，拒绝时不得扣费或改版。过期 revision 优先按现有冲突处理。

### 建议的 state.tactics 初始快照

```json
{
  "ids":["soyo","tomori","deepseek"],"upgraded":false,"bonuses":["compute"],
  "steps":26,"manual":0,"last":0,"combo":false,"energy":0,"ultimate":0,"support":0,
  "active_count":0,"ultimate_count":0,"passive":0,"assist":0,
  "cool":{"active":0,"ultimate":0},"free":0,"free_until":0,"shields":0,"rescue":false,
  "echo":0,"chorus":0,"turbo":0,"field":0,"pulses":0,"next_pulse":0,"forecast":[],"note":""
}
```

- HTTP 遵守 snake_case。A 需在 api.js 把 active_count、ultimate_count、free_until、next_pulse 转为当前视图的 activeCount、ultimateCount、freeUntil、nextPulse。Mock 初始化时部分字段尚未出现，正式响应建议给出上面的默认值。
- manual、passive、assist 分别是累计成功手动配对数、被动触发数、支援已用次数。支援每局一次。forecast 是路径数组，每条路径为 Coordinate[]。note 只展示，不作为判定依据。
- last 为上次成功配对时间，cool 各值、echo、chorus、turbo、field、free_until、next_pulse 为服务端 Unix 毫秒时间，0 为未激活。建议响应补 server_now_ms 供 A 校正显示。建议单次免费用 free=1 且 free_until=null 表示持续到使用，A 转换为本局常驻。禁止信任浏览器时间。
- 到期结算与技能、配对必须串行。塔菲按 4 秒间隔最多 3 次，断线补算未处理的到期次数，已处理的不得再算。建议 B 用同一函数处理恢复与 pulse，跨多个间隔只提交一次版本。A 在恢复后清除旧预测并用返回快照重绘。
- 剧情局合法坐标但配对失败时仍可能扣步、消耗护盾、重置连击、触发支援，因此返回 200 和新 state，**revision 加一**。这与经典规则不同，须在 Issue 中单独批准。先完成最后一对则胜利，未清盘再判步数和时间，玩偶救援每局至多一次。
- 通关时 B 对每位上阵角色好感 +2，记录 wins。选项使回复角色 +1。好感 3 开支线，6 强化主角。奖励和选择均按 game_id 去重。当前 [skills.js](skills.js) 在浏览器结算，接入后 A 必须停用本地重复加奖，并用服务端结果替换缓存。未做跨设备账号。

## 4. C 引擎协作提案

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

### 当前 Mock 的角色规则，供 B、C 对照

简单 6×6、180 秒、26 步，普通 8×8、240 秒、44 步。主动消耗 30，终极消耗 60，强化各减 5。普通配对主能量 +10、终极 +6，连击额外 +4、终极改为 +8，上限分别为 100、60。连击窗口 4.5 秒。B 负责限次、状态、计时和事务，C 负责路径、换位和计分。所有触发条件、冷却与上限见 [characters.js](characters.js)、[skill-rules.js](skill-rules.js) 和 [mock-tactics.js](mock-tactics.js)。

| ID | 主动 / 终极 | 被动 / 一次性支援 |
| --- | --- | --- |
| anon | 下次成功配对免费 / 15 秒内两次免费 | 连击 +5 能量 / 第三对 +18 能量 |
| tomori | 18 秒内窗口变 9 秒且连击 +6 能量 / 18 秒连击双倍分 | 每对 +2 能量 / 半盘 +20 终极 |
| taki | 标记最优一对 / 预测三对 | 每两对 +6 终极 / 首对 +15 能量 |
| soyo | 行列轮转 / 矩形重排 | 每对 +3 终极 / 首次失误 +16 能量 |
| rana | 至多三组交换，30% 加一步 / 随机换位，50% 加三步否则加两盾 | 每两对 +4 能量 / 首次主动 +20 终极 |
| taffy | 至多两组换位，30% 加盾 / 三次领域，各换一组，40% 加一步 | 连击 +5 终极 / 剩四分之一 +30 能量 |
| deepseek | 补扣费后缺口的 60% 或辅助储能最多 30，每对转至多 10 终极 / 20 秒充能 +50% | 每两对 +7 能量 / 首次连击 +18 终极 |
| anon_doll | 一次失误免扣步 / 首次耗尽时加 15 秒及 3 步 | 每两对 +3 终极 / 第三对 +24 终极 |

队伍不分位置计算组合，每项最多一次。爱音与灯连击 +3 能量，爱音与素世免费配对 +30 分，灯与立希窗口 +1.5 秒且提示多一对，DeepSeek 在队时充能 +20%，爱音与玩偶开局一盾，塔菲与乐奈随机奖励概率加 20 个百分点。默认解锁前四人，1 胜解锁 rana、taffy，2 胜解锁 deepseek、anon_doll。

## 5. 一起验收

1. B 启动同源服务，A 不加 mock 参数。经典局登录、创建、刷新恢复、消除、重排、通关和排行走真实 HTTP。B 用第二个会话读取第一局应为 404，重复 revision 应为 409，重复结算只入榜一次。
2. C 用固定盘覆盖直连、两拐、绕外圈、第三拐失败、死局修复、非法目标和操作前后计数守恒。B 验证相同坐标、空格及无路径的处理，区分格式错误和有效失误。
3. 契约通过后 A 开启正式请求映射。用素世行移、DeepSeek 储能、塔菲跨两个周期恢复和玩偶最后一步救援联调。模拟并发 skill 与 match，只准一笔成功。检查失败不扣能量、最后一对优先胜利、重连不重复加奖。
4. 前端自测只覆盖 Mock 和视图。真实服务、Python 接口、并发事务、跨端时间及排行榜隔离需 B、C 联调确认。角色图和配音的公开分发授权需另行核对。
