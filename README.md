# 连连看小游戏

本仓库用于开发一个前后端分离的网页连连看小游戏。项目需求、模块边界与协作约定见 [AGENTS.md](AGENTS.md)。

## 项目结构

- `frontend/`：HTML、CSS、原生 JavaScript 前端
- `backend/`：FastAPI 服务；`backend/engine/` 预留给独立游戏引擎
- `tests/`：引擎与 API 测试
- `docs/GITHUB_SETUP.md`：GitHub 协作准备指南
- `frontend/INTEGRATION.md`：前端实际联网接口、Mock 范围与未来扩展提案
- `docs/BACKEND_API_REVIEW.md`：本次后端接口核对、修改与验证范围

## 团队分工

| 成员 | 负责内容 |
| --- | --- |
| 23-567 | 前端开发（`frontend/`） |
| sjiegg | 核心玩法与游戏引擎开发（`backend/engine/`） |
| tgyygph | 独立审查与验收 |
| Liubinger | 后端开发（`backend/`，不含 `backend/engine/`） |

## 当前状态

前端已提供基础版、后端+Mock剧情版和独立 Mock剧情版。两个联网入口共用 `frontend/api.js` 的 10 个基础 HTTP 接口，创建对局只传 `difficulty`，不向后端发送编队、技能或本机分数；剧情扩展仍是提案。公共说明见 [AGENTS.md 第 5.4 节](AGENTS.md#54-当前前端入口与后端联调补充2026-12-29)。

后端已有基础路由、临时会话、SQLite、事务内会话校验、超时与版本处理、响应结构校验和排行榜。当前 `backend/engine/` 仍为空壳：服务可以启动、提供页面、登录和查询榜单，但创建真实对局会返回 500 `INTERNAL_ERROR`（游戏引擎尚未就绪）。完整玩法须等 C 实现第 6 节八个函数后联调；本次没有修改或替代引擎。

## 本地运行

要求 Python 3.10。首次运行可在仓库根目录执行：

```powershell
py -3.10 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
```

启动后端：

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

浏览器入口为 `http://localhost:8000/`，API 文档为 `http://localhost:8000/docs`。运行测试：

`/story.html` 为后端+Mock剧情版，同样需要真实引擎才能开局；`/?mock=1` 为独立 Mock剧情版，可在引擎接入前演示。两个联网入口各自保存临时登录凭证，但共用按难度区分的基础排行榜。

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

默认 SQLite 文件会写入 `backend/linkup.sqlite3`，也可通过环境变量 `LINKUP_DATABASE_PATH` 指定其他路径。

API 测试使用独立临时数据库和明确的引擎测试桩，不会读写默认游戏数据库。测试还会在随机本机端口启动 FastAPI，并运行前端原有联调脚本；需要已安装 Node.js（前端原说明使用 24，本次环境为 26），未安装时该项会明确跳过，不代表联调通过。前端自身回归：

```powershell
node --test frontend/*.test.mjs
```

真实引擎交付后，使用独立测试库验证原有前端脚本。在一个终端启动：

```powershell
$env:LINKUP_DATABASE_PATH = Join-Path $env:TEMP 'linkup-integration.sqlite3'
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

在另一个终端执行：

```powershell
node frontend/check-api.mjs http://127.0.0.1:8000
```

脚本会创建同名临时会话和已放弃对局，并尝试退出；不会制造通关成绩。当前空壳引擎运行此命令会在建局阶段失败，这是尚未完成的接入项。脚本通过后仍需验收真实寻路、完整清盘、死局重排及浏览器交互。
