# Script to generate self-signed SSL certificate for localhost development
# Run this script in PowerShell

Write-Host "=== Generating SSL Certificate for Localhost ===" -ForegroundColor Green
Write-Host ""

$certsDir = $PSScriptRoot
$configFile = Join-Path $certsDir "localhost.conf"
$keyFile = Join-Path $certsDir "server.key"
$certFile = Join-Path $certsDir "server.crt"

# Check if OpenSSL is installed
try {
    $opensslVersion = openssl version
    Write-Host "OpenSSL found: $opensslVersion" -ForegroundColor Green
}
catch {
    Write-Host "OpenSSL not found. Please install OpenSSL first." -ForegroundColor Red
    Write-Host "Download from: https://slproweb.com/products/Win32OpenSSL.html" -ForegroundColor Yellow
    exit 1
}

# Backup old certificates if they exist
if (Test-Path $keyFile) {
    $timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
    Move-Item $keyFile "$keyFile.backup_$timestamp" -Force
    Write-Host "Backed up existing server.key" -ForegroundColor Yellow
}

if (Test-Path $certFile) {
    $timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
    Move-Item $certFile "$certFile.backup_$timestamp" -Force
    Write-Host "Backed up existing server.crt" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Generating new SSL certificate..." -ForegroundColor Cyan

# Generate private key and certificate
openssl req -x509 -nodes -days 365 -newkey rsa:2048 -keyout "$keyFile" -out "$certFile" -config "$configFile"

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "Certificate generated successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Files created:" -ForegroundColor Cyan
    Write-Host "  Private Key: $keyFile"
    Write-Host "  Certificate: $certFile"
    Write-Host ""
    
    # Display certificate information
    Write-Host "Certificate Information:" -ForegroundColor Cyan
    openssl x509 -in "$certFile" -text -noout | Select-String "Subject:|Issuer:|Not Before|Not After|DNS:"
    
    Write-Host ""
    Write-Host "=== Next Steps ===" -ForegroundColor Green
    Write-Host "1. Trust the certificate (run as Administrator):"
    Write-Host "   .\trust-certificate.ps1"
    Write-Host ""
    Write-Host "2. Update .env file:"
    Write-Host "   USE_SSL=true"
    Write-Host ""
    Write-Host "3. Restart the back-end server"
    Write-Host ""
}
else {
    Write-Host "Error generating certificate" -ForegroundColor Red
    exit 1
}
