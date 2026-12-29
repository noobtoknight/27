param(
    [switch]$NoBrowser,
    [ValidateSet('Panel','Start','Stop','Invite','Open','Status')]
    [string]$Action='Panel'
)
$ErrorActionPreference='Stop'
$site='https://151.234.223.193/'
$address='192.168.100.2'
$entry=Join-Path $PSScriptRoot 'server.cjs'
$modePath=Join-Path $env:LOCALAPPDATA 'RelayPrivate\registration-mode'
$pattern='^("[^"]+node.exe"|\S*node.exe)\s+"?'+[regex]::Escape($entry)+'"?(?: --local)?(?: --8080)?$'

function Get-27Service {
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
        ([string]$_.CommandLine).Trim() -match $pattern
    }
}
function Get-27State {
    $service=@(Get-27Service)
    $state='Off'
    if ($service.Count) {
        $state='Not ready'
        $listening=Get-NetTCPConnection -LocalAddress $address -LocalPort 443 -State Listen -ErrorAction SilentlyContinue
        if ($listening -and $listening.OwningProcess -in $service.ProcessId) { $state='On' }
    }
    $mode='Invite'
    if ([IO.File]::Exists($modePath) -and [IO.File]::ReadAllText($modePath) -ceq 'open') { $mode='Open' }
    [pscustomobject]@{Server=$state;Registration=$mode}
}
function Invoke-27Action([string]$Command) {
    $lock=New-Object System.Threading.Mutex($false,'Local\Run27Website')
    try {
        try { $held=$lock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $held=$true }
        if (!$held) { throw 'Another action is running. Please try again.' }
        switch ($Command) {
            'Start' {
                if (!(Get-27Service)) {
                    if (!(Get-NetIPAddress -IPAddress $address -AddressState Preferred -ErrorAction SilentlyContinue)) {
                        throw "The local address $address is unavailable. Check your connection."
                    }
                    & (Join-Path $PSScriptRoot 'start.ps1') | Out-Null
                }
                if ((Get-27State).Server -ne 'On') { throw '27 is not listening on HTTPS. Check server.log or stop local-only mode.' }
                $page=& "$env:SystemRoot\System32\curl.exe" --noproxy '*' --fail --silent --max-time 10 $site
                if ($LASTEXITCODE -ne 0 -or ($page -join '') -notmatch 'id="login"') {
                    throw "Server started, but this PC could not verify $site. Check the IP and certificate."
                }
            }
            'Stop' {
                & (Join-Path $PSScriptRoot 'stop.ps1') | Out-Null
                for ($i=0; $i -lt 20 -and (Get-27Service); $i++) { Start-Sleep -Milliseconds 150 }
                if (Get-27Service) { throw '27 has not stopped yet. Refresh the status.' }
            }
            {$_ -in 'Invite','Open'} {
                [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($modePath))
                [IO.File]::WriteAllText($modePath,$Command.ToLowerInvariant())
            }
        }
        Get-27State
    } finally {
        if ($held) { $lock.ReleaseMutex() }
        $lock.Dispose()
    }
}

# Preserve the previous unattended start command.
if ($NoBrowser -and $Action -eq 'Panel') { $Action='Start' }
if ($Action -ne 'Panel') {
    Invoke-27Action $Action
    return
}

Add-Type -AssemblyName PresentationFramework
function Update-27Report {
    try {
        $lines=& (Get-Command node.exe).Source (Join-Path $PSScriptRoot 'diagnostics.cjs')
        if ($LASTEXITCODE) {throw 'Cannot read local call data.'}
        $report.Text=$lines -join [Environment]::NewLine
        $report.ScrollToHome()
        $info.Text='Updated ' + (Get-Date -Format 'HH:mm:ss') + ' on this PC. No audio, video or messages.'
    } catch { $info.Text=$_.Exception.Message }
}
function Show-27Report {
    $viewer=[Windows.Markup.XamlReader]::Parse([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'call-report.xaml')))
    $viewer.Owner=$panel
    $viewer.Icon=$panel.Icon
    $report=$viewer.FindName('Report')
    $info=$viewer.FindName('Info')
    $viewer.FindName('Reload').Add_Click({Update-27Report})
    $viewer.FindName('Copy').Add_Click({
        try {
            [Windows.Clipboard]::SetText($report.Text)
            $info.Text='Copied to clipboard.'
        } catch { $info.Text='Clipboard unavailable. Select the text and press Ctrl+C.' }
    })
    Update-27Report
    [void]$viewer.ShowDialog()
}
function Show-27State($State) {
    $on=$State.Server -eq 'On'
    $off=$State.Server -eq 'Off'
    $open=$State.Registration -eq 'Open'
    $ui.Status.Text=if ($on) {'ON'} elseif ($off) {'OFF'} else {'NOT READY'}
    $ui.Status.Foreground=if ($on) {'#C6FF3A'} else {'#FF8399'}
    $ui.Start.IsEnabled=$off
    $ui.Stop.IsEnabled=!$off
    $ui.Visit.IsEnabled=$on
    foreach ($option in 'Invite','Open') {
        $selected=$option -eq $State.Registration
        $ui[$option].Background=if ($selected) {'#BFAFFF'} else {'#272E3D'}
        $ui[$option].Foreground=if ($selected) {'#10131A'} else {'#F5F7FD'}
        $ui[$option].Content=if ($option -eq 'Open') {'Free to join'} else {'Invite only'}
        if ($selected) { $ui[$option].Content='✓  '+$ui[$option].Content }
    }
    $ui.Detail.Text=if ($open) {'Anyone can create a member account with a username and password.'} else {'New accounts require a 12-digit invite code.'}
}
function Invoke-27PanelAction([string]$Command) {
    if ($Command -eq 'Stop' -and [Windows.MessageBox]::Show($panel,'Stopping 27 ends active calls and closes temporary rooms. Stop now?','Stop 27','YesNo','Warning','No') -ne 'Yes') { return }
    $panel.Cursor='Wait'
    try {
        $ui.Feedback.Foreground='#B9C4D5'
        $ui.Feedback.Text=''
        $result=Invoke-27Action $Command
        Show-27State $result
        $ui.Feedback.Text=switch ($Command) {
            'Start' {'HTTPS verified on this PC.'}
            'Stop' {'Website stopped.'}
            'Invite' {'Invite-only registration saved.'}
            'Open' {'Free registration saved. Existing accounts are unchanged.'}
            default {'Status updated.'}
        }
    } catch {
        $ui.Feedback.Foreground='#FF91A4'
        $ui.Feedback.Text=$_.Exception.Message
        try { Show-27State (Get-27State) } catch {}
    } finally { $panel.Cursor='Arrow' }
}
try {
    $panel=[Windows.Markup.XamlReader]::Parse([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'run27.xaml')))
    $panel.Icon=Join-Path $PSScriptRoot '27.ico'
    $ui=@{}
    foreach ($id in 'Status','Start','Stop','Invite','Open','Detail','Refresh','Visit','Feedback','Logo','Logs') {
        $ui[$id]=$panel.FindName($id)
    }
    $ui.Logo.Source=$panel.Icon
    foreach ($id in 'Start','Stop','Invite','Open','Refresh') {
        $ui[$id].Add_Click({ param($sender,$eventArgs) Invoke-27PanelAction $sender.Name })
    }
    $ui.Logs.Add_Click({Show-27Report})
    $ui.Visit.Add_Click({Start-Process -FilePath $site})
    Show-27State (Get-27State)
    if ($MyInvocation.InvocationName -eq '.') { return }
    [void]$panel.ShowDialog()
} catch {
    if ($MyInvocation.InvocationName -eq '.') { throw }
    [void][Windows.MessageBox]::Show($_.Exception.Message,'Run 27','OK','Error')
    exit 1
}
