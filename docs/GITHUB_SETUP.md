# VS Code 与 GitHub｜四人团队开工准备指南

适用：连连看小游戏，3 名开发者＋1 名审查员；四人共享一个 GitHub 仓库。以下以 Windows + VS Code 为例，优先给出图形界面操作，Git 指令作为备选。

## 一、分清工具

- VS Code：编辑和运行代码的本地工具，内置 Git 图形操作。
- Git：本地版本管理工具，负责提交、分支、合并等。
- GitHub：共享远程仓库，负责同步代码、Issue、PR 和审查。
- Codex / 其他 Agent：在成员自己的工作区和功能分支内辅助开发，不替代 GitHub 权限与团队审查。

所谓“连接 VS Code 与 GitHub”，主要是安装 Git，并 Clone 共享远程仓库到本地，让本地仓库的 `origin` 指向 GitHub 仓库。

## 二、仓库所有者：只需配置一次

- [ ] 创建一个 GitHub 仓库（建议私有；除非团队同意公开源码）。
- [ ] 初始化 main，建议创建 README，避免空仓库没有初始分支。
- [ ] 仓库 Settings → Collaborators（或 Manage access）→ Add people，邀请其余三个成员，各自接受邀请。以 GitHub 用户名确认身份，不用 Git 提交邮箱猜测账号。
- [ ] 将任务书作为根目录的 `AGENTS.md`，本指南放到 `docs/GITHUB_SETUP.md`，一起提交。
- [ ] 共同填好人员代号，并建立初始 Issue、任务负责人及相互依赖。
- [ ] 进入 Settings → Branches 或 Rules → Rulesets，保护 main（若当前套餐支持）：
  - 要求通过 Pull Request 合并。
  - 至少需要 1 名审核者批准，团队另约定由 D 审查（若 D 自己提交 PR，则由其他独立审查员审查）。
  - 新修改后撤销旧审批或要求重新审批（若可配置）。
  - 禁止强制推送与删除 main；尽量不允许绕过规则。
  - 后续有 CI 时，再将对应成功状态设为必需检查。
- [ ] 按任务书第 7 节统一开启 Squash and merge，关闭其他 PR 合并方式，并启用合并后自动删除来源分支。
- [ ] 确认仓库的 Clone URL，例如 `https://github.com/<owner>/<repo>.git`，发给其他三人。

注意：个人 GitHub Free 私有仓库可能不支持强制分支保护。在不升级的情况下，仍然执行“main 不直接 Push、必须经过指定审查员审查”的团队约定；不要误以为系统会自动拦截。个人仓库普通 collaborator 通常具备写权限。D 需具备审查与合并所需的仓库权限；若有更细粒度的权限管理需求，可视需要采用组织仓库及相应角色，第一版无需强行增加复杂性。

## 三、四位成员：每人自己的电脑都要准备

### 1. 安装与环境验证

- [ ] 安装 Git for Windows：https://git-scm.com/downloads
- [ ] 安装 VS Code：https://code.visualstudio.com/
- [ ] 安装 Python 3.10：https://www.python.org/downloads/（请选择 3.10 系列，而非最新版）（建议勾选 Add Python to PATH，四人都安装以便联调、审查）。
- [ ] VS Code 建议扩展（根据需要安装）：
  - Python（Microsoft）：后端及引擎开发；
  - GitHub Pull Requests（GitHub）：在 VS Code 内创建、查看、审查 PR；
  - Codex 或团队选定的 AI 开发工具（可选，各自使用自己的账户）。
- [ ] 打开 VS Code 新终端（Terminal → New Terminal），验证：

```powershell
git --version
python --version
```

Windows 若 `python` 无法使用，可检查 Python 安装或尝试 `py -3.10 --version`。Git 安装完成后若 VS Code 尚未识别，需要重启编辑器。

### 2. Git 提交身份配置

本指南默认所有成员已接受仓库邀请，并完成所需 GitHub 访问授权；不展开账号登录操作。

首次使用 Git 时配置提交作者：

```powershell
git config --global user.name "你的名字"
git config --global user.email "你的GitHub验证邮箱或noreply邮箱"
```

核对：

```powershell
git config --global user.name
git config --global user.email
```

这里的 name/email 是 commit 作者信息，不决定 GitHub 推送权限。若推送返回 403，应确认仓库地址及成员写入权限；不要将密码或访问令牌写进仓库 URL。

### 3. Clone 共享仓库（图形界面）

1. 在 GitHub 仓库主页点击绿色 Code，复制 HTTPS 地址。
2. VS Code 按 Ctrl+Shift+P，输入并选择 Git: Clone，粘贴地址。
3. 选择存放项目的本地父文件夹，然后打开已克隆的项目。
4. 确认仓库可信，再信任工作区。
5. 点击左侧 Source Control（源代码管理），确认能够看到分支及 Git 操作。

若已经创建过本地目录，不要随意在其中再次 Git Init 或 Clone 出嵌套仓库。使用 Clone 得到的目录作为唯一项目根目录。

备选终端命令（请替换真实仓库地址）：

```powershell
git clone https://github.com/<owner>/<repo>.git
cd <repo>
git remote -v
git status
git branch --show-current
```

remote 应指向共享仓库；初始分支应为 main。四人各自拥有独立本地副本，却共享同一个远程仓库。

## 四、第一次验证本地开发环境

使用支持 Python 3.10 的依赖版本（由项目固定）。仓库完成基础初始化、存在依赖文件后，在 VS Code 打开仓库根目录，运行：

```powershell
py -3.10 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
```

也可在 VS Code 通过 Ctrl+Shift+P → Python: Select Interpreter 选择本项目 `.venv`。直接使用虚拟环境解释器可避免 PowerShell 激活脚本执行策略问题。

后端实现后，按项目 README 的最终说明运行；按任务书约定的示例为：

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

浏览器访问 `http://localhost:8000/`；接口开发时可访问 `http://localhost:8000/docs` 查看 FastAPI 接口页面（如果启用）。测试文件和依赖齐备后执行：

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

前端 A 可在后端未完成时使用约定好的 mock 模式；具体启动方法由 A 写进 README。不要把仓库初始化和功能已经完成混为一谈。

确认 `.gitignore` 排除 `.venv/`、`__pycache__/`、`.pytest_cache/`、`.env`、本地数据库运行文件（如 `*.db`、`*.sqlite3` 及 WAL/SHM）、日志和私有密钥；保留可共享的配置模板（如 `.env.example`）。每位成员可本地创建自己的环境，不要提交整个虚拟环境。

## 五、日常开发：以一个任务为单位

分支命名和完整协作规则以任务书第 7 节为准。

### 图形界面优先

| 步骤 | VS Code / GitHub 操作 |
| --- | --- |
| 1. 认领 | 在 GitHub Issues 中认领一个明确任务，了解相关接口 |
| 2. 更新 main | 在 VS Code 左下角确认/切换 main；Source Control 的 … 菜单执行 Pull |
| 3. 建立功能分支 | 左下角分支名 → Create new branch；例如 feat/frontend-layout |
| 4. 开发 | 在该分支使用 VS Code / AI 编辑，只改任务负责范围 |
| 5. 本地提交 | Source Control 查看每个文件 diff，点击 + 暂存所需文件；输入提交信息后 Commit |
| 6. 推送分支 | 点击 Publish Branch 或 Push，确认远程目标是共享仓库 |
| 7. 发起 PR | GitHub 网页的 Compare & pull request，或 VS Code 的 GitHub Pull Requests 扩展；base 选 main，compare 选自己的分支 |
| 8. 指定审查员 | 在 PR 的 Reviewers 设置 D 的 GitHub 用户名；若 D 为作者则指定另一位独立审查员 |
| 9. 修改反馈 | 继续原分支修复 → Commit → Push，PR 自动更新 |
| 10. 合并 | 审查员独立审查通过后执行 Squash and merge；不自行批准自己的代码 |

对于同一任务，可以多次提交和推送；不要为每一行代码都新建分支。尚未完成可以先创建 Draft PR，待可审查时转为正式 PR。

### 等价 Git 命令（非必须）

工作区干净时，从最新 main 创建功能分支：

```powershell
git switch main
git pull --ff-only origin main
git switch -c feat/frontend-layout
```

开发与检查后：

```powershell
git status
git diff
git add frontend/
git commit -m "feat(frontend): create game board"
git push -u origin feat/frontend-layout
```

随后在 GitHub 网站创建 PR。git add 的目录只是示例，按实际修改选择文件。Commit 是本地版本记录，Push 才上传到远程；Push 到自己的分支不等于合并 main。

## 六、审查员 D 的操作

1. GitHub → Pull requests → 进入被分派的 PR。
2. 核对 base/compare、关联 Issue、测试信息及文件变化。必要时 Clone 或切换 PR 分支进行本地测试。
3. 打开 Files changed，检查 AI 是否越界修改、接口契约是否一致、功能与测试是否可靠。
4. 通过 Review changes 选择：
   - Comment：提出一般意见；
   - Request changes：要求修改；
   - Approve：验收通过。
5. 若需要变更，由原开发者修复并继续 Push；基于最新提交复审后，审查员检查、必要时修改最终提交标题及描述，再执行 Squash and merge。
6. 校验 main 的最新状态，关闭对应 Issue（可在 PR 写 Closes #编号）。

审查员首先是质量责任人，不是负责把冲突全部强行解决的人。发生接口冲突时，相关开发者先协商。

## 七、其他人的功能先合并了，怎么办？

仍在开发的分支，不会自动获得别人已经合并到 main 的修改。开发者应定期将远程 main 同步到自己的功能分支；未提交的工作先合理保存。

```powershell
git switch feat/frontend-layout
git fetch origin
git merge origin/main
```

也可以在 VS Code 的命令面板中执行 Git: Fetch，再在当前功能分支使用 Git: Merge Branch，选择 origin/main（界面也可按版本称为远程 main）。

如果出现冲突，使用 VS Code Merge Editor 仔细比较 Current / Incoming，结合三方共同祖先与实际业务需求解决。不要默认全部接受某一边；由责任人确认后再测试、提交并推送。Git 能合并文本，却不能自动判断不同实现能否协同运行。

任务已压缩合并后，先切回 main 并拉取最新代码；确认旧功能分支无须保留的独立工作，再清理该分支（如 GitHub 已自动删除远程分支，仅需清理本地分支）。若 Git 因压缩合并后的历史不同提示未完全合并，先核实 PR 与未纳入的提交，不要盲目强制删除。开启下一任务时，从最新 main 创建新分支，不复用旧分支。

## 八、正式开工检查表

| 人员 | 确认事项 |
| --- | --- |
| 仓库所有者 | 仓库创建、邀请及权限、任务书、main 规则 |
| A/B/C | 已获得访问权限、已 Clone、环境可用、理解两套接口、自己功能分支 |
| D | 能访问仓库、能收 PR 审查请求、清楚批准及合并流程 |
| 全员 | 能完成一次演练 PR；能看到合并后的提交；明白禁止直接 Push main |

建议四人先进行一次无冲突、低风险的演练，例如由一名开发者创建功能分支，在 README 中增加经团队确认的贡献信息，提交 PR，由 D 审核合并，其他成员拉取验证。完成后再正式开展开发。

## 九、官方参考资料

- GitHub：邀请个人仓库协作者：https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/inviting-collaborators-to-a-personal-repository
- GitHub：受保护分支及可用套餐：https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
- VS Code：GitHub 集成：https://code.visualstudio.com/docs/sourcecontrol/github
- VS Code：仓库与远程操作：https://code.visualstudio.com/docs/sourcecontrol/repos-remotes
- VS Code：源代码管理入门：https://code.visualstudio.com/docs/sourcecontrol/quickstart

界面语言、版本和账户套餐可能导致菜单名称略有差异，以上以官方操作流程为准。
