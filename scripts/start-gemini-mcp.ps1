param(
    [int]$Port = 8787
)

$ErrorActionPreference = "Stop"
$WorkspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ServerScript = Join-Path $PSScriptRoot "mcp-readonly-server.mjs"

# Generate 6-digit Pairing PIN and Static OAuth fallback credentials
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$pinBytes = New-Object byte[] 4
$rng.GetBytes($pinBytes)
$pinNum = ([BitConverter]::ToUInt32($pinBytes, 0) % 900000) + 100000
$PairingPin = "$pinNum"

$secBytes = New-Object byte[] 16
$rng.GetBytes($secBytes)
$StaticSecret = ($secBytes | ForEach-Object { $_.ToString("x2") }) -join ""
$StaticClientId = "kalain-gemini-readonly"

$Cloudflared = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $Cloudflared) {
    $fallback = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
    if (Test-Path $fallback) { $Cloudflared = $fallback }
}
if (-not $Cloudflared) {
    Write-Error "cloudflared.exe not found. Please install Cloudflare Tunnel (cloudflared)."
    exit 1
}

$env:MCP_PORT = "$Port"
$env:MCP_PAIRING_PIN = $PairingPin
$env:MCP_STATIC_CLIENT_ID = $StaticClientId
$env:MCP_STATIC_CLIENT_SECRET = $StaticSecret
$env:MCP_WORKSPACE_ROOT = $WorkspaceRoot

$logDir = Join-Path $env:TEMP "kalain-mcp-logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$cfErrLog = Join-Path $logDir "cloudflared_err.log"
$cfOutLog = Join-Path $logDir "cloudflared_out.log"
Remove-Item $cfErrLog, $cfOutLog -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Starting Kalain Read-Only MCP + OAuth 2.1 Server on http://127.0.0.1:$Port ..." -ForegroundColor Cyan
$mcpProc = Start-Process -FilePath "node" -ArgumentList @($ServerScript) -NoNewWindow -PassThru

Start-Sleep -Milliseconds 800
if ($mcpProc.HasExited) {
    Write-Error "MCP server failed to start (exit code $($mcpProc.ExitCode))."
    exit 1
}

Write-Host "Starting Cloudflare Quick Tunnel..." -ForegroundColor Cyan
$cfProc = Start-Process -FilePath $Cloudflared `
    -ArgumentList @("tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:$Port") `
    -RedirectStandardOutput $cfOutLog `
    -RedirectStandardError $cfErrLog `
    -NoNewWindow -PassThru

$publicHost = $null
for ($i = 0; $i -lt 45; $i++) {
    Start-Sleep -Milliseconds 500
    if ($cfProc.HasExited) {
        Write-Error "cloudflared exited unexpectedly."
        break
    }
    foreach ($lf in @($cfErrLog, $cfOutLog)) {
        if (Test-Path $lf) {
            $content = Get-Content $lf -Raw -ErrorAction SilentlyContinue
            if ($content -match "https://[a-zA-Z0-9-]+\.trycloudflare\.com") {
                $publicHost = $Matches[0]
                break
            }
        }
    }
    if ($publicHost) { break }
}

if (-not $publicHost) {
    Write-Host "Failed to obtain trycloudflare.com URL. Logs:" -ForegroundColor Red
    if (Test-Path $cfErrLog) { Get-Content $cfErrLog | Select-Object -Last 20 }
    if (-not $mcpProc.HasExited) { Stop-Process -Id $mcpProc.Id -Force -ErrorAction SilentlyContinue }
    if (-not $cfProc.HasExited) { Stop-Process -Id $cfProc.Id -Force -ErrorAction SilentlyContinue }
    exit 1
}

$fullMcpUrl = "$publicHost/mcp"
try { Set-Clipboard -Value $fullMcpUrl } catch {}

Write-Host ""
Write-Host "========================================================================" -ForegroundColor Green
Write-Host "  Kalain Read-Only MCP (OAuth 2.1 + PKCE) is LIVE! (Copied to Clipboard)" -ForegroundColor Green
Write-Host "========================================================================" -ForegroundColor Green
Write-Host "  1) MCP Server URL (paste into Gemini -> 关联应用 -> + 自定义):" -ForegroundColor Yellow
Write-Host "     $fullMcpUrl" -ForegroundColor White
Write-Host ""
Write-Host "  2) 6-Digit Pairing PIN (enter on the OAuth consent page):" -ForegroundColor Yellow
Write-Host "     $PairingPin" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Optional Static OAuth Fallback (only if manual fields are needed):" -ForegroundColor DarkGray
Write-Host "     Client ID     : $StaticClientId" -ForegroundColor DarkGray
Write-Host "     Client Secret : $StaticSecret" -ForegroundColor DarkGray
Write-Host "  Security: Read-Only | Jailed to $WorkspaceRoot | .env blocked" -ForegroundColor DarkGray
Write-Host "  Press Ctrl+C to stop both MCP server and Cloudflare Tunnel." -ForegroundColor DarkGray
Write-Host "========================================================================" -ForegroundColor Green
Write-Host ""

try {
    Wait-Process -Id $mcpProc.Id
} finally {
    if ($cfProc -and -not $cfProc.HasExited) { Stop-Process -Id $cfProc.Id -Force -ErrorAction SilentlyContinue }
    if ($mcpProc -and -not $mcpProc.HasExited) { Stop-Process -Id $mcpProc.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "`nStopped MCP server and Cloudflare Tunnel cleanly." -ForegroundColor Yellow
}
