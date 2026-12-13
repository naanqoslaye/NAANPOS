@echo off
title NAANPOS Launcher
echo Starting NAANPOS Backend (http://localhost:8000) and Frontend (http://localhost:3000)...
start "NAANPOS Backend" powershell -NoExit -ExecutionPolicy Bypass -File "%~dp0start-backend.ps1"
timeout /t 2 /nobreak >nul
start "NAANPOS Frontend" powershell -NoExit -ExecutionPolicy Bypass -File "%~dp0start-frontend.ps1"
timeout /t 2 /nobreak >nul
start "" http://localhost:3000
