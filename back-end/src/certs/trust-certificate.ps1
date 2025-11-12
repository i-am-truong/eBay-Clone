# Trust SSL Certificate - Run as Administrator

Write-Host "=== Installing Certificate ===" -ForegroundColor Green

# Check admin
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "ERROR: Must run as Administrator" -ForegroundColor Red
    exit 1
}

$certFile = Join-Path $PSScriptRoot "server.crt"

if (-not (Test-Path $certFile)) {
    Write-Host "ERROR: Certificate not found" -ForegroundColor Red
    exit 1
}

# Install certificate
$cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($certFile)
$store = New-Object System.Security.Cryptography.X509Certificates.X509Store("Root", "CurrentUser")
$store.Open("ReadWrite")
$store.Add($cert)
$store.Close()

Write-Host "Certificate installed successfully!" -ForegroundColor Green
Write-Host "Subject: $($cert.Subject)"
Write-Host "Valid: $($cert.NotBefore) to $($cert.NotAfter)"
Write-Host ""
Write-Host "Next: Set USE_SSL=true in .env and restart server"
