# OEPS Phase 6: Docker Sandbox Runner Image Builder
# Run this script in PowerShell to build the isolated sandbox execution images

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " OEPS Phase 6: Docker Sandbox Images Setup & Verification" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Verify Docker Engine is running
Write-Host "`n[1/3] Checking Docker Engine availability..." -ForegroundColor Yellow
try {
    $dockerInfo = docker info 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Docker Desktop / Engine is not currently running." -ForegroundColor Red
        Write-Host "Please start Docker Desktop and ensure the Linux container engine is active." -ForegroundColor Yellow
        exit 1
    }
    Write-Host "Docker Engine is active and communicating successfully." -ForegroundColor Green
} catch {
    Write-Host "ERROR: Failed to invoke docker CLI: $_" -ForegroundColor Red
    exit 1
}

# 2. Build Unified Runner Image (contains Python 3, OpenJDK 17, G++)
Write-Host "`n[2/3] Building unified multi-language sandbox image (oeps-runner:latest)..." -ForegroundColor Yellow
docker build -t oeps-runner:latest -f server/docker/Dockerfile.runner server/docker

if ($LASTEXITCODE -eq 0) {
    Write-Host "oeps-runner:latest built successfully." -ForegroundColor Green
    # Tag for individual language targets as well
    docker tag oeps-runner:latest oeps-runner-python:latest
    docker tag oeps-runner:latest oeps-runner-java:latest
    docker tag oeps-runner:latest oeps-runner-cpp:latest
    Write-Host "Tagged aliases: oeps-runner-python, oeps-runner-java, oeps-runner-cpp." -ForegroundColor Green
} else {
    Write-Host "WARNING: Unified build encountered an issue. Attempting individual builds..." -ForegroundColor Yellow
    docker build -t oeps-runner-python:latest -f server/docker/Dockerfile.python server/docker
    docker build -t oeps-runner-java:latest -f server/docker/Dockerfile.java server/docker
    docker build -t oeps-runner-cpp:latest -f server/docker/Dockerfile.cpp server/docker
}

# 3. Verify Images
Write-Host "`n[3/3] Verifying built sandbox images in Docker..." -ForegroundColor Yellow
docker images | Select-String "oeps-runner"

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host " OEPS Sandbox Images Ready for Evaluation!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan
