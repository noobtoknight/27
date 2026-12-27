param([switch]$LocalOnly)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$entry=Join-Path $PSScriptRoot server.cjs
if(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {$_.CommandLine -like "*$entry*"}){throw 'Already running. Stop first.'}
$arguments=@($entry)
if($LocalOnly){$arguments+='--local'}
$p=Start-Process (Get-Command node.exe).Source -WindowStyle Hidden -ArgumentList $arguments -WorkingDirectory $PSScriptRoot -RedirectStandardError "$PSScriptRoot\server.log" -PassThru
Start-Sleep -Milliseconds 900
if($p.HasExited){throw (Get-Content .\server.log -Raw)}
$request=[System.Net.WebRequest]::Create('http://127.0.0.1/')
$request.Proxy=$null
$request.Timeout=5000
$response=$request.GetResponse()
try { [int]$response.StatusCode } finally { $response.Dispose() }
"PID $($p.Id)"
