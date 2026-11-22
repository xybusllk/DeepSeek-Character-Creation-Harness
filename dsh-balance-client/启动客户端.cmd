@echo off
setlocal
cd /d "%~dp0"
set "EXE=release\DeepSeekCharacterCreationHarness-win32-x64\DeepSeekCharacterCreationHarness.exe"
if exist "%EXE%" (
  start "" "%EXE%"
) else (
  echo 未找到打包后的 exe，正在启动开发模式...
  call run-client.cmd
)
endlocal
