$entry=Join-Path $PSScriptRoot server.cjs
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
  ([string]$_.CommandLine).Trim() -match ('^("[^"]+node.exe"|\S*node.exe)\s+"?'+[regex]::Escape($entry)+'"?( --local)?( --8080)?$')
} | ForEach-Object {Stop-Process -Id $_.ProcessId -ErrorAction Stop; "Stopped $($_.ProcessId)"}
