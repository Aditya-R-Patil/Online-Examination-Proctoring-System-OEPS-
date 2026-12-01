# OEPS Administrator Password Reset Utility (Windows PowerShell)
# Prompts for new password using hidden terminal input (Read-Host -AsSecureString)

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " OEPS System Administrator Password Reset" -ForegroundColor Cyan
Write-Host " Target: admin@oeps.edu (ID: 1, Role: admin)" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "Password requirements:" -ForegroundColor Yellow
Write-Host "  * Minimum 8 characters in length" -ForegroundColor Yellow
Write-Host "  * At least one uppercase letter (A-Z)" -ForegroundColor Yellow
Write-Host "  * At least one lowercase letter (a-z)" -ForegroundColor Yellow
Write-Host "  * At least one numeric digit (0-9)" -ForegroundColor Yellow
Write-Host "  * At least one special character (!@#$%^&*...)" -ForegroundColor Yellow
Write-Host "----------------------------------------------------------------"

# 1. Prompt for password securely with hidden terminal input
$secPassword = Read-Host -Prompt "Enter NEW Administrator Password" -AsSecureString

if (-not $secPassword) {
    Write-Host "`n[ERROR] No password entered." -ForegroundColor Red
    exit 1
}

$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPassword)
$plainPassword = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
[System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

# 2. Pass in-memory to Node.js reset script (never written to disk or logged)
$env:NEW_ADMIN_PASSWORD = $plainPassword
node server/src/scripts/resetAdminPassword.js
$env:NEW_ADMIN_PASSWORD = $null
$plainPassword = $null
