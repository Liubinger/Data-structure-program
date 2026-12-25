# 连连看小游戏

本仓库用于开发一个前后端分离的网页连连看小游戏。项目需求、模块边界与协作约定见 [AGENTS.md](AGENTS.md)。

## 项目结构

- `frontend/`：HTML、CSS、原生 JavaScript 前端
- `backend/`：FastAPI 服务；`backend/engine/` 预留给独立游戏引擎
- `tests/`：引擎与 API 测试
- `docs/GITHUB_SETUP.md`：GitHub 协作准备指南

## 团队分工

| 成员 | 负责内容 |
| --- | --- |
| 23-567 | 前端开发（`frontend/`） |
| sjiegg | 核心玩法与游戏引擎开发（`backend/engine/`） |
| tgyygph | 独立审查与验收 |
| Liubinger | 后端开发（`backend/`，不含 `backend/engine/`） |

## 当前状态

后端 API、临时会话和 SQLite 数据层已有基础实现；完整游戏流程仍需前端和 `backend/engine/` 核心玩法接入。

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

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

默认 SQLite 文件会写入 `backend/linkup.sqlite3`，也可通过环境变量 `LINKUP_DATABASE_PATH` 指定其他路径。
