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
| tgyygph | 固定审查员（独立审查与验收） |
| Liubinger | 后端开发（`backend/`，不含 `backend/engine/`） |

## 当前状态

目前仅建立项目目录与文件框架，尚未实现游戏功能。

## 计划运行方式

后端服务将提供前端静态文件与 `/api/...` 接口，开发完成后的入口为 `http://localhost:8000/`。具体安装、启动和测试命令由对应模块实现时补充。
