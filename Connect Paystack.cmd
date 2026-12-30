@echo off
cd /d "%~dp0"
call npm.cmd run set-paystack --silent
pause
