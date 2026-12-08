@echo off
setlocal

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0update_desktop.ps1" -RepositoryPath "%~dp0" -NoPause
if errorlevel 1 (
  echo The index.html update failed.
  pause
  exit /b 1
)

echo index.html has been updated. No desktop .exe was rebuilt.
pause
