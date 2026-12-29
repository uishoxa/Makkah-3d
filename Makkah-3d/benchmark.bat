@echo off
rem Compares v6.2 with the current version on this computer.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Page benchmark.html -Baseline 14f6a6b
pause
