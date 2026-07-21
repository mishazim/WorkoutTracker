<#
.SYNOPSIS
    Smoke-test the deployed WorkoutTracker web app from your PC, simulating the POSTs
    the iPhone would send on arrive/leave.

.EXAMPLE
    .\test_webhook.ps1 -Url "https://script.google.com/macros/s/XXXX/exec" `
        -Secret "gt_REPLACE_ME" -Action both

.NOTES
    -Action both : send "start", wait, then "end" (a full visit).
    -Action start / end : send just one.
    The web app redirects to googleusercontent; Invoke-RestMethod follows it.
#>

param(
    [Parameter(Mandatory = $true)][string]$Url,
    [Parameter(Mandatory = $true)][string]$Secret,
    [ValidateSet('start', 'end', 'both')][string]$Action = 'both',
    [int]$GapSeconds = 5
)

$ErrorActionPreference = 'Stop'

function Send-GymAction([string]$act) {
    $body = @{ action = $act; secret = $Secret } | ConvertTo-Json -Compress
    Write-Host ">> POST $act" -ForegroundColor Cyan
    try {
        $resp = Invoke-RestMethod -Uri $Url -Method Post -Body $body `
            -ContentType 'application/json'
        $resp | ConvertTo-Json -Depth 6
    }
    catch {
        Write-Warning "Request failed: $($_.Exception.Message)"
    }
}

if ($Action -in @('start', 'both')) { Send-GymAction 'start' }

if ($Action -eq 'both') {
    Write-Host "(waiting $GapSeconds s before ending...)" -ForegroundColor DarkGray
    Start-Sleep -Seconds $GapSeconds
}

if ($Action -in @('end', 'both')) { Send-GymAction 'end' }

if ($Action -eq 'both') {
    Write-Host "`nNote: a 'both' run only spans $GapSeconds s, which is under the" -ForegroundColor Yellow
    Write-Host "12-min minimum, so it will report 'discarded'. That's expected - it" -ForegroundColor Yellow
    Write-Host "confirms the round-trip works. Use -Action start, then later" -ForegroundColor Yellow
    Write-Host "-Action end, to create a real LOGGED session." -ForegroundColor Yellow
}
