# 后端接口核对记录

日期：2026-12-29。任务：以前端实际联网接口为准，核对并修改后端非引擎代码，同步接口说明。

## 核对基线和范围

- 前端来源：已合并的 `5b61907`；核对 `frontend/api.js`、`frontend/http-contract.js`、`frontend/check-api.mjs`、`frontend/INTEGRATION.md` 及前端契约测试。
- 后端来源：原 `feat/backend-development` 的 `bb0a7fd`，包含尚未合入 main 的后端实现；本次在其上创建 `fix/backend-frontend-contract`，保留原开发分支。它已包含上述最新 main 前端提交。
- 修改范围：`backend/` 非 engine 部分、`tests/test_api.py`、根目录接口文档和本文。前端代码、`backend/engine/`、引擎函数签名、数据库结构和依赖均未修改。
- 本文是本地核对与自测记录，不代替 D 的独立 PR 审查。本次没有提交、推送或合并，也没有创建远程 Issue。后续由负责人关联任务 Issue 并按团队流程送审。

## 实际前端接口

基础版与后端+Mock剧情版都只调用下表。`P` 表示需要临时会话 Bearer Token。

| 请求 | 鉴权 | 前端发送 | 成功响应 |
| --- | --- | --- | --- |
| POST `/api/login` | 无 | `nickname` | 200：`token`、`nickname` |
| POST `/api/logout` | P | 无请求体 | 200：`success=true` |
| POST `/api/games` | P | `difficulty=easy/normal` | 201：`state` |
| GET `/api/games/active` | P | 无请求体 | 200：`state` 或 null |
| GET `/api/games/{game_id}` | P | 路径 ID | 200：`state`，可读取本会话终局 |
| POST `/api/games/{game_id}/match` | P | `p1`、`p2`、`revision` | 200：`matched`、`path`、`reshuffled`、`state` |
| POST `/api/games/{game_id}/hint` | P | `revision` | 200：`pair`、`state` |
| POST `/api/games/{game_id}/shuffle` | P | `revision` | 200：`state` |
| POST `/api/games/{game_id}/abandon` | P | `revision` | 200：`state`，状态 lost |
| GET `/api/ranking?difficulty=easy/normal` | 无 | 必填查询难度 | 200：`difficulty`、`items`，最多 50 条 |

完整 GameState 字段仍为 `game_id`、`difficulty`、`board`、`score`、`remaining_seconds`、`status`、`hints_left`、`shuffles_left`、`revision`。easy 使用 6×6、180 秒；normal 使用 8×8、240 秒。字段类型、计分与错误响应沿用 AGENTS.md 第 4～5 节。

`/story.html` 只把角色与本机技能叠加在基础 HTTP 表现上，不发送剧情建局参数。`/?mock=1` 的技能、限步、领域和特殊挑战仅使用浏览器 Mock。INTEGRATION.md 已明确区分正式接口和未来提案，因此没有把第 3 节的 `/skill`、`/pulse`、进度或选项请求加入后端。

## 发现的问题与修改

| 核对项 | 修改前 | 本次结果 |
| --- | --- | --- |
| 会话事务边界 | HTTP 依赖先校验会话，游戏事务不复查；排队期间退出或过期仍可能进入游戏服务 | 在游戏事务内校验会话，并在建局计算、游戏动作计算后复查；排行昵称来自同一事务中的会话记录 |
| 数据库锁与时间 | 在获取数据库写锁前读取时间，排队后可能沿用过时剩余时间 | 获得事务锁后读取服务器时间 |
| 计算跨越截止时间 | 只在计算开始前判断超时 | 引擎返回后、写回前复查；到期只提交原局 lost、revision +1，动作、得分和道具均不提交，返回 GAME_FINISHED |
| 响应结构 | 成功响应缺少公开响应模型；错误尺寸的引擎返回值可能入库并被前端拒绝 | 为全部基础路由声明响应模型；在提交前校验 GameState、提示和路径结构，异常响应按统一 500 处理并回滚 |
| 重排边界 | 直接采信引擎返回的新盘 | 检查尺寸、空位、图案数量和可用匹配；失败返回 SHUFFLE_FAILED，不扣道具、不推进动作版本 |
| 缓存 | 依赖浏览器请求的 no-store | API 响应也明确设置 Cache-Control: no-store |
| 前端恢复与排行 | 已有基础实现，需要更完整的验证证据 | 补测同名隔离、同版本并发、终局查询、通关重复提交、最佳记录更新、四键排序、50 条限制和难度隔离 |

统一写操作入口复用同一组会话、归属、状态、版本与时间检查，仍由 C 的八个函数决定路径、移除、提示、重排、计分与清盘；未在服务层补写核心算法。

## 文档核对

- AGENTS.md 原第 5 节与实际基础请求一致，但没有三入口说明及当前刷新恢复细节。新增第 5.4 节说明正式/Mock 边界、事务时间要求、响应校验与验证范围；原 HTTP 路径、字段和第 6 节引擎契约不变。
- README.md 原“前端仍需接入”的状态已过时。现已列出三个入口、真实引擎缺失时的行为、隔离测试库和前端联调脚本运行方法。
- `frontend/INTEGRATION.md` 已明确表示无需新增剧情接口，无须改写。`docs/GITHUB_SETUP.md` 的服务启动与测试命令仍适用。

## 验证结果

本次环境：Windows、Python 3.10 虚拟环境、Node.js 26.13.1。没有新增或升级项目依赖。

| 执行 | 结果 | 覆盖范围 |
| --- | --- | --- |
| `.venv/Scripts/python.exe -m pytest -q` | 27 passed | 临时会话、API、SQLite 事务、超时与并发、响应校验、成绩与排行 |
| `node --test frontend/*.test.mjs` | 51 passed | 原有前端契约与 Mock 回归，未修改前端测试 |
| pytest 中运行原 `frontend/check-api.mjs` | PASS，两种难度均通过，无跳过 | 真实本机 Uvicorn/FastAPI、隔离 SQLite、引擎测试桩；随机端口，测试后关闭服务 |

API 测试仍有两条既有依赖弃用警告（OpenTelemetry 日志 API、Starlette 的 httpx TestClient），不影响本次通过；没有为消除警告升级依赖。

## 仍需联调

当前仓库 `backend/engine/` 是空壳。真实服务可以提供页面、登录、退出和榜单；创建对局会返回 500 `INTERNAL_ERROR`，提示游戏引擎尚未就绪。测试桩只用于测试，不会注入正常启动的应用。

待 C 提供引擎后，按 README 的隔离测试库启动命令运行前端 checker，再由 A/C/D 验证真实寻路、初始完整可解性、死局重排、完整清盘与浏览器动画、刷新和断线恢复。本次没有执行真实引擎测试或人工浏览器验收，不将测试桩结果视为完整游戏交付。
