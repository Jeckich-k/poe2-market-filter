$ErrorActionPreference = 'Stop'

$TaskName = 'PoE2MarketFilterHourlySync'
$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue

if (-not $existing) {
  Write-Host "Task '$TaskName' is not installed."
  exit 0
}

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
Write-Host "Task '$TaskName' removed successfully."
