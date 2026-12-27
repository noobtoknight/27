param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$site = 'https://151.234.223.193/'
$address = '192.168.100.2'
$entry = Join-Path $PSScriptRoot 'server.cjs'
$lock = New-Object System.Threading.Mutex($false,'Local\Run27Website')
if (-not $lock.WaitOne(0)) { $lock.Dispose(); return }
try {
    $pattern = '^("[^"]+node.exe"|\S*node.exe)\s+"?' + [regex]::Escape($entry) + '"?(?: --local)?$'
    $running = Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
        Where-Object { ([string]$_.CommandLine).Trim() -match $pattern }
    if (-not $running) {
        if (-not (Get-NetIPAddress -IPAddress $address -AddressState Preferred -ErrorAction SilentlyContinue)) {
            throw "آدرس داخلی $address روی این کامپیوتر فعال نیست. اتصال به مودم را بررسی کن."
        }
        & (Join-Path $PSScriptRoot 'start.ps1') | Out-Null
        $running = Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
            Where-Object { ([string]$_.CommandLine).Trim() -match $pattern }
    }
    $listener = Get-NetTCPConnection -LocalAddress $address -LocalPort 443 -State Listen -ErrorAction SilentlyContinue
    if (-not $listener -or $listener.OwningProcess -notin @($running.ProcessId)) {
        throw 'سرویس 27 روی پورت ۴۴۳ آماده نیست. ممکن است فقط حالت محلی روشن باشد یا پورت اشغال باشد.'
    }
    $page = & "$env:SystemRoot\System32\curl.exe" --noproxy '*' --fail --silent --max-time 10 $site
    if ($LASTEXITCODE -ne 0 -or ($page -join '') -notmatch 'id="login"') {
        throw "سرور روشن است، اما آدرس $site از این کامپیوتر پاسخ معتبر نداد. اینترنت، آی‌پی عمومی و گواهی سایت را بررسی کن."
    }
    if ($NoBrowser) { Write-Output "27 ready - PID $($listener.OwningProcess) - $site" }
    else { Start-Process -FilePath $site }
} catch {
    if ($NoBrowser) { throw }
    Add-Type -AssemblyName System.Windows.Forms
    $message = $_.Exception.Message + [Environment]::NewLine + "گزارش سرور در $PSScriptRoot\server.log"
    [void][System.Windows.Forms.MessageBox]::Show($message,'27','OK','Warning')
    exit 1
} finally {
    $lock.ReleaseMutex()
    $lock.Dispose()
}
