@echo off
setlocal
cd /d "%~dp0frontend" || goto missing
if not exist "story.html" goto missing
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 18 ? 0 : 1)" >nul 2>&1
if not errorlevel 1 (
  node preview.cjs
  if not errorlevel 1 exit /b
)
py -3 -c "import http.server,sys; assert sys.version_info >= (3,10)" >nul 2>&1
if not errorlevel 1 (
  py -3 preview.py
  if not errorlevel 1 exit /b
)
python -c "import http.server,sys; assert sys.version_info >= (3,10)" >nul 2>&1
if not errorlevel 1 (
  python preview.py
  if not errorlevel 1 exit /b
)
echo Cannot start. Please install Node.js 18+ or Python 3.10+.
pause
exit /b 1
:missing
echo Keep this launcher next to the frontend folder in the repository root.
pause
exit /b 1
