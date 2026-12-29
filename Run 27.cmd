@echo off
title 27 - Website
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -STA -File "%~dp0run27.ps1" %*
exit /b %errorlevel%
