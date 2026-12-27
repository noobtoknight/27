@echo off
title 27 - Website
echo Checking 27 and opening https://151.234.223.193/ ...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -File "%~dp0run27.ps1" %*
exit /b %errorlevel%
