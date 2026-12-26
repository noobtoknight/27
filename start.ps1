param([switch]$LocalOnly,[ValidateSet(80,8080)][int]$Port=80)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$entry=Join-Path $PSScriptRoot server.cjs
if(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {$_.CommandLine -like "*$entry*"}){throw 'Already running. Stop first.'}
$arguments=@($entry)
if($LocalOnly){$arguments+='--local'}
if($Port -eq 8080){$arguments+='--8080'}
$p=Start-Process (Get-Command node.exe).Source -WindowStyle Hidden -ArgumentList $arguments -WorkingDirectory $PSScriptRoot -RedirectStandardError "$PSScriptRoot\server.log" -PassThru
Start-Sleep -Milliseconds 900
if($p.HasExited){throw (Get-Content .\server.log -Raw)}
Invoke-RestMethod "http://127.0.0.1:$Port/status" -NoProxy
"PID $($p.Id)"
