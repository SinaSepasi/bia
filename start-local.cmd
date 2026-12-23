@echo off
rem Bia, local copy. First run builds the sample data. Close this window to stop.
cd /d "%~dp0"
set PORT=3200
set BIA_WEB=%~dp0web\out
set NODE_NO_WARNINGS=1
if not exist server\data-demo\bia.db (set BIA_DATA=%~dp0server\data-demo& node server/seed.ts)
set BIA_DATA=%~dp0server\data-demo
start "" http://localhost:3200/
node server/main.ts
