@echo off
rem Auslieferung bauen: prueft den Stand, testet, baut und legt ZIP und EXE
rem unter ..\Turniermanager-Builds\<Version> (<Commit>)\ ab. Optional: --smoke
rem Alle Pfade relativ zu diesem Ordner.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js nicht gefunden. Bitte Node 22 installieren. & pause & exit /b 1)
node scripts\build-release.js %*
set BUILD_RESULT=%ERRORLEVEL%
echo.
pause
exit /b %BUILD_RESULT%
