@echo off
cd /d "%~dp0"
call npm.cmd run set-email --silent
pause
