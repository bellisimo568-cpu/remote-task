export default function agentInstallerScript({ appUrl, token }) {
  return `# Taskwatch - installs only after a real report has reached the dashboard.
param(
  [string]$AppUrl = "${appUrl}",
  [string]$Token = "${token}"
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$dir = Join-Path $env:LOCALAPPDATA "Taskwatch"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$agentPath = Join-Path $dir "taskwatch-agent.ps1"
$downloadPath = Join-Path $dir "taskwatch-agent.download.ps1"
$logPath = Join-Path $dir "agent-error.log"

function Show-AgentError {
  if (Test-Path -LiteralPath $logPath) {
    Write-Host ""
    Write-Host "  Latest agent error details:" -ForegroundColor Yellow
    Get-Content -LiteralPath $logPath -Tail 5 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_ }
  }
}

Write-Host ""
Write-Host "  Taskwatch installer" -ForegroundColor Cyan
Write-Host "  Downloading and checking the agent..."
try {
  Invoke-WebRequest -Uri "$AppUrl/api/agent/script?token=$Token" -OutFile $downloadPath -UseBasicParsing -ErrorAction Stop
} catch {
  $status = 0
  try { if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = [int]$_.Exception.Response.StatusCode } } catch { }
  if ($status -eq 401) {
    throw "This token is not recognised by the app. Copy a fresh setup command from the Devices page and run it again."
  }
  throw ("Could not reach " + $AppUrl + " from this PC. Detail: " + $_.Exception.Message)
}

# Catch a failed download or PowerShell syntax error before hiding any window.
$parseTokens = $null
$parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($downloadPath, [ref]$parseTokens, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) {
  throw ("The downloaded agent cannot start: " + $parseErrors[0].Message)
}
$parameterNames = @($ast.ParamBlock.Parameters | ForEach-Object { $_.Name.VariablePath.UserPath })
if ($parameterNames -notcontains "ReportOnce") {
  throw "The published agent is out of date. Publish the updated app, then run this setup command again."
}
if ((Get-Content -LiteralPath $downloadPath -Raw) -notmatch 'AgentVersion = "5"') {
  throw "The published agent is out of date. Publish the updated app, then run this setup command again."
}

# Do not claim a successful installation until Windows has sent actual measurements.
Write-Host "  Sending this PC's first report (this may take up to a minute)..."
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $downloadPath -ReportOnce
if ($LASTEXITCODE -ne 0) {
  Show-AgentError
  throw "Setup stopped: the first report was not accepted. The connection error is printed above; the agent was not installed."
}

# Replace only this installed agent; leave all other PowerShell sessions alone.
$existing = @(Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue)
foreach ($process in $existing) {
  if ($process.ProcessId -ne $PID -and $process.CommandLine -and $process.CommandLine.IndexOf($agentPath, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
  }
}
Move-Item -LiteralPath $downloadPath -Destination $agentPath -Force

$startup = [Environment]::GetFolderPath("Startup")
$oldCmd = Join-Path $startup "Taskwatch Agent.cmd"
if (Test-Path -LiteralPath $oldCmd) { Remove-Item -LiteralPath $oldCmd -Force }
$launcher = Join-Path $startup "Taskwatch Agent.vbs"
$vbs = @'
Set sh = CreateObject("WScript.Shell")
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""__AGENT__""", 0, False
'@
Set-Content -LiteralPath $launcher -Value ($vbs.Replace("__AGENT__", $agentPath)) -Encoding Default

# Start directly: a disabled Windows Script Host must not silently prevent reporting now.
$arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $agentPath + '"'
$running = Start-Process powershell.exe -ArgumentList $arguments -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 2
$running.Refresh()
if ($running.HasExited) {
  Show-AgentError
  throw "The background agent stopped. Any recorded error is printed above."
}

Write-Host ""
Write-Host "  First report received. The agent is now running in the background." -ForegroundColor Green
Write-Host "  Open your dashboard to see this PC's measurements."
Write-Host "  It also starts silently at Windows sign-in."
Write-Host "  To remove automatic startup: delete 'Taskwatch Agent' from shell:startup."
Write-Host ""
`;
}