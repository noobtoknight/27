$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$link = Join-Path $desktop 'Run 27.lnk'
$script = Join-Path $PSScriptRoot 'Run 27.cmd'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($link)
if ((Test-Path -LiteralPath $link) -and $shortcut.TargetPath -ne $script) {
    throw 'Another shortcut already uses this name.'
}
$shortcut.TargetPath = $script
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.IconLocation = (Join-Path $PSScriptRoot '27.ico') + ',0'
$shortcut.Description = 'Control the 27 website and new account registration'
$shortcut.WindowStyle = 7
$shortcut.Save()
Write-Output $link
