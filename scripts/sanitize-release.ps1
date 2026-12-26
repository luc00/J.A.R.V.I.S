<#
.SYNOPSIS
  Sanitizes and exports the J.A.R.V.I.S Starter / Commercial Clean Package on Windows.
.PARAMETER ResetLocalDesktopState
  Optional switch to wipe local desktop runtime folders (%USERPROFILE%\Jarvis\Data\sessions,
  logs, usage.jsonl, jobs.json, mcp.json and %USERPROFILE%\.gg\auth.json).
  Does NOT touch application source code.
#>
param(
  [switch]$ResetLocalDesktopState
)

$ErrorActionPreference = "Stop"

if ($ResetLocalDesktopState) {
  Write-Host "Resetting local desktop state (optional buyer/release machine cleanup)..."
  $desktopTargets = @(
    (Join-Path $env:USERPROFILE ".gg\auth.json"),
    (Join-Path $env:USERPROFILE "Jarvis\Data\sessions"),
    (Join-Path $env:USERPROFILE "Jarvis\Data\logs"),
    (Join-Path $env:USERPROFILE "Jarvis\Data\usage.jsonl"),
    (Join-Path $env:USERPROFILE "Jarvis\Data\jobs.json"),
    (Join-Path $env:USERPROFILE "Jarvis\Data\mcp.json")
  )
  foreach ($target in $desktopTargets) {
    if (Test-Path $target) {
      Remove-Item -Path $target -Recurse -Force
      Write-Host "  Removed: $target"
    }
  }
}

Write-Host "Running Node clean release sanitizer & anti-secret check..."
node scripts/sanitize-release.mjs
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

Write-Host "Clean release ready in .\dist-release\"
