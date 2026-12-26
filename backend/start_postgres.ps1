$ErrorActionPreference = "Stop"
$PgCtl = "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe"
$PgReady = "C:\Program Files\PostgreSQL\17\bin\pg_isready.exe"
$DataDir = Join-Path $PSScriptRoot ".pgdata"
$LogFile = Join-Path $DataDir "postgres.log"

& $PgReady -h 127.0.0.1 -p 5433 | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host "SeferNet PostgreSQL is already running on 127.0.0.1:5433."
    exit 0
}

& $PgCtl -D $DataDir -l $LogFile -o "-p 5433 -k $env:TEMP" start
Start-Sleep -Seconds 1
& $PgReady -h 127.0.0.1 -p 5433
