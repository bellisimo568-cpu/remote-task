// Builds the PowerShell agent the user runs on their Windows PC.
// The agent posts process snapshots to /api/agent/snapshot and executes the
// end-task commands returned in the response.

// The PC must always call the published app. An editor preview address
// (localhost or a sandbox host) is unreachable from the PC, so the agent
// would run hidden and never report anything.
import agentInstallerScript from "@/lib/agentInstallerScript";

export const PUBLIC_APP_URL = "https://remote-task-pro.base44.app";

export function buildAgentScript({ token, interval = 5 }) {
  const script = `# Taskwatch agent - reports this PC's processes and runs end-task commands.
# Keep this window open. Close it (or press Ctrl+C) to disconnect the PC.

param(
  [string]$AppUrl = "__APP_URL__",
  [string]$Token = "__TOKEN__",
  [int]$IntervalSeconds = __INTERVAL__,
  [switch]$ReportOnce
)

$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$logDir = Join-Path $env:LOCALAPPDATA "Taskwatch"
New-Item -ItemType Directory -Force -Path $logDir -ErrorAction SilentlyContinue | Out-Null
$logPath = Join-Path $logDir "agent-error.log"
$cores = [Environment]::ProcessorCount
$prevCpu = @{}

Write-Host ""
Write-Host "  Taskwatch agent" -ForegroundColor Cyan
Write-Host "  PC:    $env:COMPUTERNAME"
Write-Host "  App:   $AppUrl"
Write-Host "  Posts every $IntervalSeconds seconds. Press Ctrl+C to stop."
Write-Host ""

$headers = @{ "X-Agent-Token" = $Token }
$streamScreen = $false
$AgentVersion = "5"
$lastFrameProblem = ""
$lastFrameProblemAt = [datetime]::MinValue

# Frame problems are reported to the dashboard, so the reason is visible without opening a log file.
function Report-FrameProblem {
  param([string]$message)
  $now = Get-Date
  if ($message -eq $lastFrameProblem -and ($now - $lastFrameProblemAt).TotalSeconds -lt 60) { return }
  $script:lastFrameProblem = $message
  $script:lastFrameProblemAt = $now
  try {
    $body = @{ message = $message; stage = "Live screen"; scope = "screen" } | ConvertTo-Json -Compress
    Invoke-RestMethod -Uri "$AppUrl/api/agent/diagnose" -Method Post -Headers $headers -ContentType "application/json" -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 10 | Out-Null
  } catch { }
}

# Grabs the screen. Tries the normal capture first, then Windows' own copy of the desktop.
function Get-ScreenBitmap {
  $firstError = ""
  try {
    Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
    Add-Type -AssemblyName System.Drawing -ErrorAction Stop
    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    if (-not $bounds -or $bounds.Width -lt 1 -or $bounds.Height -lt 1) { throw "Windows reported no screen" }
    $bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
    $g.Dispose()
    return $bmp
  } catch {
    $firstError = $_.Exception.Message
  }
  try {
    if (-not ("TaskwatchScreen" -as [type])) {
      $source = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public class TaskwatchScreen {
  [DllImport("user32.dll")] static extern IntPtr GetDesktopWindow();
  [DllImport("user32.dll")] static extern IntPtr GetWindowDC(IntPtr hWnd);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
  [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr dest, int x, int y, int w, int h, IntPtr src, int sx, int sy, int rop);
  public static Bitmap Grab() {
    int w = GetSystemMetrics(78);
    int h = GetSystemMetrics(79);
    if (w < 1 || h < 1) { w = GetSystemMetrics(0); h = GetSystemMetrics(1); }
    if (w < 1 || h < 1) { throw new Exception("Windows reported no screen size"); }
    Bitmap bmp = new Bitmap(w, h, PixelFormat.Format24bppRgb);
    using (Graphics g = Graphics.FromImage(bmp)) {
      IntPtr hdc = g.GetHdc();
      IntPtr src = GetWindowDC(GetDesktopWindow());
      BitBlt(hdc, 0, 0, w, h, src, 0, 0, 0x00CC0020);
      ReleaseDC(GetDesktopWindow(), src);
      g.ReleaseHdc(hdc);
    }
    return bmp;
  }
}
"@
      Add-Type -TypeDefinition $source -ErrorAction Stop
    }
    return [TaskwatchScreen]::Grab()
  } catch {
    throw ("Could not capture the screen: " + $firstError + " / " + $_.Exception.Message)
  }
}

# Grabs the screen and returns it as a small base64 JPEG.
function Capture-Frame {
  try {
    $bmp = Get-ScreenBitmap
    # Avoid Math.Min's integer overload: it rounds a fractional scale to zero,
    # turning a full desktop into a single pixel of changing colour.
    [double]$scale = 720.0 / [double]$bmp.Width
    if ($scale -gt 1.0) { $scale = 1.0 }
    $w = [math]::Max(1, [int]($bmp.Width * $scale))
    $h = [math]::Max(1, [int]($bmp.Height * $scale))
    if ($w -lt 160 -or $h -lt 90) {
      $bmp.Dispose()
      throw "The captured desktop is too small to display. Unlock the PC and keep a display connected."
    }
    $small = New-Object System.Drawing.Bitmap $w, $h
    $g2 = [System.Drawing.Graphics]::FromImage($small)
    $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g2.DrawImage($bmp, 0, 0, $w, $h)
    $g2.Dispose()
    $bmp.Dispose()
    $codec = $null
    foreach ($c in [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders()) {
      if ($c.MimeType -eq "image/jpeg") { $codec = $c }
    }
    if (-not $codec) { $small.Dispose(); return @{ ok = $false; error = "Windows has no JPEG encoder" } }
    $encParams = New-Object System.Drawing.Imaging.EncoderParameters 1
    $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 40
    $ms = New-Object System.IO.MemoryStream
    $small.Save($ms, $codec, $encParams)
    $bytes = $ms.ToArray()
    $ms.Dispose()
    $small.Dispose()
    return @{ ok = $true; data = [Convert]::ToBase64String($bytes) }
  } catch {
    return @{ ok = $false; error = $_.Exception.Message }
  }
}

while ($true) {
  $stage = "Reading system memory"
  try {
    $os = Get-CimInstance Win32_OperatingSystem -OperationTimeoutSec 15 -ErrorAction Stop
    $totalMb = [math]::Round($os.TotalVisibleMemorySize / 1024)
    $freeMb = [math]::Round($os.FreePhysicalMemory / 1024)
    $usedMb = $totalMb - $freeMb
    $memPct = 0
    if ($totalMb -gt 0) { $memPct = [math]::Round(($usedMb / $totalMb) * 100, 1) }

    $stage = "Reading running processes"
    $procs = Get-Process -ErrorAction Stop
    $list = New-Object System.Collections.ArrayList
    $newPrev = @{}
    $cpuSum = 0

    foreach ($p in $procs) {
      if ($p.Id -le 4) { continue }
      $cpuSeconds = 0
      try { if ($null -ne $p.CPU) { $cpuSeconds = [double]$p.CPU } } catch { }
      $key = [string]$p.Id
      $cpuPct = 0
      if ($prevCpu.ContainsKey($key)) {
        $delta = $cpuSeconds - $prevCpu[$key]
        if ($delta -gt 0) { $cpuPct = [math]::Round(($delta / $IntervalSeconds / $cores) * 100, 1) }
      }
      $newPrev[$key] = $cpuSeconds
      $cpuSum = $cpuSum + $cpuPct
      $windowTitle = ""
      try { if ($p.MainWindowTitle) { $windowTitle = [string]$p.MainWindowTitle } } catch { }
      # Long browser/document titles must not cause the entire report to be rejected.
      if ($windowTitle.Length -gt 400) { $windowTitle = $windowTitle.Substring(0, 400) }
      $memMb = [math]::Max(0, [math]::Round($p.WorkingSet64 / 1MB, 1))
      $null = $list.Add([pscustomobject]@{
        pid    = [int]$p.Id
        name   = [string]$p.ProcessName
        cpu    = [double]$cpuPct
        mem_mb = [double]$memMb
        title  = $windowTitle
      })
    }
    $prevCpu = $newPrev

    $cpuTotal = [math]::Round($cpuSum, 1)
    if ($cpuTotal -gt 100) { $cpuTotal = 100 }
    if ($cpuTotal -lt 0) { $cpuTotal = 0 }

    $top = $list | Sort-Object -Property cpu -Descending | Select-Object -First 150

    # Wi-Fi state, so the console can show and control the current network.
    $wifiConnected = $false
    $wifiSsid = ""
    try {
      $wifiAdapters = @(Get-NetAdapter -ErrorAction Stop | Where-Object {
        $_.PhysicalMediaType -eq "Native 802.11" -or $_.InterfaceDescription -match "Wi-?Fi|Wireless|WLAN|802\\.11"
      })
      foreach ($a in $wifiAdapters) { if ($a.Status -eq "Up") { $wifiConnected = $true } }
    } catch { }
    try {
      foreach ($line in (netsh wlan show interfaces)) {
        if ($line -match "^\\s*SSID\\s*:\\s*(.+)$") {
          $wifiSsid = $matches[1].Trim()
          if ($wifiSsid) { $wifiConnected = $true }
          break
        }
      }
    } catch { }

    $payload = @{
      hostname        = [string]$env:COMPUTERNAME
      platform        = "windows"
      cpu_percent     = [double]$cpuTotal
      memory_percent  = [double]$memPct
      memory_used_mb  = [double]$usedMb
      memory_total_mb = [double]$totalMb
      processes       = @($top)
      wifi            = @{ connected = $wifiConnected; ssid = [string]$wifiSsid }
      agent_version   = [string]$AgentVersion
    }
    $json = $payload | ConvertTo-Json -Depth 5 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)

    $stage = "Sending the report"
    $response = Invoke-RestMethod -Uri "$AppUrl/api/agent/snapshot" -Method Post -Headers $headers -ContentType "application/json; charset=utf-8" -Body $bytes -TimeoutSec 25 -UseBasicParsing -ErrorAction Stop
    if (-not $response -or $response.ok -ne $true) { throw "The server did not acknowledge the report. Check that the latest app is published." }
    if ($ReportOnce) { Write-Host "  First report accepted by the dashboard." -ForegroundColor Green }
    $stage = "Processing commands"
    $streamScreen = $false
    if ($response -and $response.stream_screen) { $streamScreen = $true }

    if ($response -and $response.commands) {
      foreach ($cmd in $response.commands) {
        $result = "done"
        $message = ""
        $results = $null
        $action = [string]$cmd.action
        if (-not $action) { $action = "kill" }
        try {
          if ($action -eq "kill") {
            $proc = Get-Process -Id $cmd.pid -ErrorAction Stop
            $label = [string]$proc.ProcessName
            Stop-Process -Id $cmd.pid -Force -ErrorAction Stop
            $message = "Ended " + $label
          } elseif ($action -eq "shutdown") {
            $message = "Shutting down"
            shutdown.exe /s /f /t 5 | Out-Null
          } elseif ($action -eq "wifi_off") {
            $ssid = [string]$cmd.target
            if (-not $ssid) { $ssid = $wifiSsid }
            $wlanNames = @()
            try {
              $wlanNames = @(Get-NetAdapter -ErrorAction Stop | Where-Object {
                $_.PhysicalMediaType -eq "Native 802.11" -or $_.InterfaceDescription -match "Wi-?Fi|Wireless|WLAN|802\\.11"
              } | Select-Object -ExpandProperty Name)
            } catch { }
            $errors = @()
            $stillOn = $false
            for ($attempt = 1; $attempt -le 3; $attempt++) {
              if ($attempt -eq 1) {
                $out = (& netsh wlan disconnect 2>&1 | Out-String)
              } else {
                $out = ""
                foreach ($n in $wlanNames) { $out += (& netsh wlan disconnect ("interface=" + $n) 2>&1 | Out-String) }
              }
              if ($LASTEXITCODE -ne 0) { $errors += ($out -replace "\\s+", " ").Trim() }
              Start-Sleep -Milliseconds 800
              $stillOn = $false
              try {
                foreach ($line in (netsh wlan show interfaces)) {
                  if ($line -match "^\\s*SSID\\s*:\\s*(.+)$" -and $matches[1].Trim()) { $stillOn = $true }
                }
              } catch { }
              if (-not $stillOn) { break }
            }
            if ($stillOn) {
              $detail = (@($errors | Where-Object { $_ } | Select-Object -Unique) -join " / ")
              if (-not $detail) { $detail = "Windows kept the wireless link up" }
              throw ("Wi-Fi did not turn off: " + $detail)
            }
            $minutes = 0
            try { $minutes = [int]$cmd.duration } catch { }
            if ($minutes -gt 0 -and $ssid) {
              $reconnect = "Start-Sleep -Seconds " + ($minutes * 60) + "; netsh wlan connect name='" + $ssid + "'"
              Start-Process "powershell.exe" -ArgumentList @("-NoProfile", "-WindowStyle", "Hidden", "-Command", $reconnect) -WindowStyle Hidden
              $message = "Wi-Fi off for " + $minutes + " minutes"
            } else {
              $message = "Wi-Fi disconnected"
            }
          } elseif ($action -eq "wifi_on") {
            $ssid = [string]$cmd.target
            if (-not $ssid) { $ssid = $wifiSsid }
            if (-not $ssid) { throw "No Wi-Fi network known yet" }
            $out = (& netsh wlan connect ("name=" + $ssid) 2>&1 | Out-String)
            if ($LASTEXITCODE -ne 0) { throw ("Could not reconnect: " + ($out -replace "\\s+", " ").Trim()) }
            $message = "Connecting to " + $ssid
          } elseif ($action -eq "launch") {
            $path = [string]$cmd.target
            if (-not $path) { throw "No app selected" }
            Start-Process -FilePath $path
            $message = "Opened " + [System.IO.Path]::GetFileNameWithoutExtension($path)
          } elseif ($action -eq "search_files") {
            $path = [string]$cmd.path
            if (-not $path -and $cmd.target) { $path = [string]$cmd.target }
            $q = [string]$cmd.query
            $found = New-Object System.Collections.ArrayList
            $seen = @{}
            if ($path) {
              # Browse one folder: its sub-folders and files, folders first.
              if (-not (Test-Path -LiteralPath $path)) { throw ("Folder not found: " + $path) }
              $filter = "*"
              if ($q) { $filter = "*" + $q + "*" }
              $items = @()
              try { $items = @(Get-ChildItem -LiteralPath $path -Filter $filter -Force -ErrorAction SilentlyContinue) } catch { $items = @() }
              foreach ($it in $items) {
                $full = [string]$it.FullName
                $key = $full.ToLower()
                if ($seen.ContainsKey($key)) { continue }
                $seen[$key] = $true
                $size = 0
                if (-not $it.PSIsContainer) { try { $size = [long]$it.Length } catch { } }
                $null = $found.Add([pscustomobject]@{ name = [string]$it.Name; path = $full; size = [double]$size; dir = [bool]$it.PSIsContainer })
                if ($found.Count -ge 300) { break }
              }
            } elseif ($q) {
              # Search the whole PC by name, within a time limit so it always answers.
              $roots = New-Object System.Collections.ArrayList
              if ($env:USERPROFILE) { $null = $roots.Add($env:USERPROFILE) }
              foreach ($d in (Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue)) {
                if ($d.Root -and -not $roots.Contains($d.Root)) { $null = $roots.Add($d.Root) }
              }
              $sw = [System.Diagnostics.Stopwatch]::StartNew()
              foreach ($root in $roots) {
                if ($found.Count -ge 200) { break }
                if ($sw.Elapsed.TotalSeconds -gt 8) { break }
                if (-not $root) { continue }
                if (-not (Test-Path -LiteralPath $root)) { continue }
                $depth = 4
                if ($root -eq $env:USERPROFILE) { $depth = 8 }
                try {
                  $items = @(Get-ChildItem -LiteralPath $root -Filter ("*" + $q + "*") -Recurse -Depth $depth -Force -ErrorAction SilentlyContinue)
                } catch { $items = @() }
                foreach ($it in $items) {
                  $full = [string]$it.FullName
                  $key = $full.ToLower()
                  if ($seen.ContainsKey($key)) { continue }
                  $seen[$key] = $true
                  $size = 0
                  if (-not $it.PSIsContainer) { try { $size = [long]$it.Length } catch { } }
                  $null = $found.Add([pscustomobject]@{ name = [string]$it.Name; path = $full; size = [double]$size; dir = [bool]$it.PSIsContainer })
                  if ($found.Count -ge 200) { break }
                }
              }
            } else {
              # This PC: the places people open most, then every drive.
              $quick = @(
                @{ n = "Desktop"; p = [Environment]::GetFolderPath("Desktop") },
                @{ n = "Downloads"; p = (Join-Path $env:USERPROFILE "Downloads") },
                @{ n = "Documents"; p = [Environment]::GetFolderPath("MyDocuments") },
                @{ n = "Pictures"; p = [Environment]::GetFolderPath("MyPictures") },
                @{ n = "Videos"; p = [Environment]::GetFolderPath("MyVideos") },
                @{ n = "Music"; p = [Environment]::GetFolderPath("MyMusic") },
                @{ n = "User folder"; p = $env:USERPROFILE },
                @{ n = "Program Files"; p = $env:ProgramFiles },
                @{ n = "Windows"; p = $env:SystemRoot }
              )
              foreach ($item in $quick) {
                if (-not $item.p) { continue }
                if (-not (Test-Path -LiteralPath $item.p)) { continue }
                $key = ([string]$item.p).ToLower()
                if ($seen.ContainsKey($key)) { continue }
                $seen[$key] = $true
                $null = $found.Add([pscustomobject]@{ name = [string]$item.n; path = [string]$item.p; size = 0; dir = $true })
              }
              foreach ($d in (Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue)) {
                if (-not $d.Root) { continue }
                $key = ([string]$d.Root).ToLower()
                if ($seen.ContainsKey($key)) { continue }
                $seen[$key] = $true
                $label = "Drive " + $d.Name + ":"
                try {
                  $vol = Get-Volume -DriveLetter $d.Name -ErrorAction SilentlyContinue
                  if ($vol -and $vol.FileSystemLabel) { $label = $vol.FileSystemLabel + " (" + $d.Name + ":)" }
                } catch { }
                $null = $found.Add([pscustomobject]@{ name = $label; path = [string]$d.Root; size = 0; dir = $true })
              }
            }
            $results = @($found | Sort-Object @{ Expression = { $_.dir }; Descending = $true }, @{ Expression = { $_.name }; Descending = $false })
            $message = $results.Count.ToString() + " items"
          } else {
            throw ("Unknown action: " + $action)
          }
        } catch {
          $result = "failed"
          $message = $_.Exception.Message
        }
        $resBody = @{ id = $cmd.id; status = $result; message = $message }
        if ($results) { $resBody["results"] = @($results) }
        $resBody = $resBody | ConvertTo-Json -Depth 6 -Compress
        try {
          Invoke-RestMethod -Uri "$AppUrl/api/agent/command-result" -Method Post -Headers $headers -ContentType "application/json" -Body ([System.Text.Encoding]::UTF8.GetBytes($resBody)) -TimeoutSec 15 | Out-Null
        } catch { }
      }
    }
  } catch {
    $detail = $_.Exception.Message
    if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $detail += " " + $_.ErrorDetails.Message }
    $detail = $detail.Replace($Token, "[redacted]")
    $status = 0
    try { if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = [int]$_.Exception.Response.StatusCode } } catch { }
    if ($status -eq 401) {
      $detail = "This PC's agent token is not recognised by the app. Copy a fresh setup command from the Devices page and run it again. Server said: " + $detail
    } elseif ($status -eq 0) {
      $detail = "The PC could not reach " + $AppUrl + ". Check the internet connection or a firewall/proxy. Detail: " + $detail
    } else {
      $detail = "The app answered HTTP " + $status + ": " + $detail
    }
    if ($detail.Length -gt 3000) { $detail = $detail.Substring(0, 3000) }
    $problem = "[" + $stage + "] " + $detail
    if ((Test-Path -LiteralPath $logPath) -and (Get-Item -LiteralPath $logPath).Length -gt 1MB) {
      Clear-Content -LiteralPath $logPath -ErrorAction SilentlyContinue
    }
    Add-Content -LiteralPath $logPath -Value ((Get-Date).ToUniversalTime().ToString("o") + " " + $problem) -Encoding UTF8 -ErrorAction SilentlyContinue
    Write-Host ("  Could not report: " + $problem) -ForegroundColor Red
    # Send the reason to the dashboard too, so it is visible without opening any file on this PC.
    try {
      $diagBody = @{ message = $problem; stage = $stage } | ConvertTo-Json -Compress
      Invoke-RestMethod -Uri "$AppUrl/api/agent/diagnose" -Method Post -Headers $headers -ContentType "application/json" -Body ([System.Text.Encoding]::UTF8.GetBytes($diagBody)) -TimeoutSec 10 | Out-Null
    } catch { }
    if ($ReportOnce) { exit 1 }
  }

  if ($ReportOnce) { exit 0 }

  # While the live view is open, send a frame about every 1.5 seconds instead of sleeping.
  if ($streamScreen) {
    $remaining = [double]$IntervalSeconds
    while ($remaining -gt 0.2) {
      $wait = [math]::Min(1.5, $remaining)
      Start-Sleep -Milliseconds ([int]($wait * 1000))
      $remaining = $remaining - $wait
      try {
        $frame = Capture-Frame
        if (-not $frame.ok) {
          Report-FrameProblem ("Could not read this PC's screen: " + $frame.error)
        } else {
          $frameBody = @{ image = $frame.data; at = (Get-Date).ToUniversalTime().ToString("o") } | ConvertTo-Json -Compress
          Invoke-RestMethod -Uri "$AppUrl/api/agent/screen" -Method Post -Headers $headers -ContentType "application/json" -Body ([System.Text.Encoding]::UTF8.GetBytes($frameBody)) -TimeoutSec 25 | Out-Null
          $script:lastFrameProblem = ""
        }
      } catch {
        $status = 0
        try { if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = [int]$_.Exception.Response.StatusCode } } catch { }
        $detail = $_.Exception.Message
        if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $detail = $detail + " " + $_.ErrorDetails.Message }
        Report-FrameProblem ("The app refused the screen frame (HTTP " + $status + "): " + $detail)
      }
    }
  } else {
    Start-Sleep -Seconds $IntervalSeconds
  }
}
`;
  return script
    .replace("__APP_URL__", PUBLIC_APP_URL)
    .replace("__TOKEN__", token)
    .replace("__INTERVAL__", String(interval));
}

export function buildRunCommand({ token }) {
  return `& { $ErrorActionPreference = 'Stop'; [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12; $agent = Join-Path $env:TEMP 'taskwatch-agent.ps1'; Invoke-WebRequest -UseBasicParsing -Uri '${PUBLIC_APP_URL}/api/agent/script?token=${token}' -OutFile $agent; & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $agent }`;
}

// One-time installer: saves the agent to a permanent folder, adds a launcher to
// the Startup folder so it runs at every logon, and starts it immediately.
export function buildInstallerScript({ token }) {
  return agentInstallerScript({ appUrl: PUBLIC_APP_URL, token });
}

export function buildInstallCommand({ token }) {
  return `& { $ErrorActionPreference = 'Stop'; [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12; $setup = Join-Path $env:TEMP 'taskwatch-setup.ps1'; Invoke-WebRequest -UseBasicParsing -Uri '${PUBLIC_APP_URL}/api/agent/install?token=${token}' -OutFile $setup; & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $setup }`;
}