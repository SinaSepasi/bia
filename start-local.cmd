@echo off
rem Bia, local copy. First run builds the sample data. Close this window to stop.
cd /d "%~dp0"
set PORT=3200
set "BIA_WEB=%~dp0web\out"
set NODE_NO_WARNINGS=1
set "BIA_DATA=%~dp0server\data-demo"
if not exist server\data-demo\bia.db node server/seed.ts
echo Sample sign-in codes: KAVEH01X  ELHAM01X  OPERAT0R
start "" http://localhost:3200/
node server/main.ts
