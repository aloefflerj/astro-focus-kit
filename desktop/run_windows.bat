@echo off
REM Installs or updates the Astro wizard for this Windows user, puts his icon on
REM the desktop, and starts him.
REM He is copied out of this folder, so that he also starts when WSL is off.
setlocal
pushd "%~dp0"
title Astro wizard
set "HOME_DIR=%LOCALAPPDATA%\AstroWizard"
set "APP=%HOME_DIR%\app"
set "VPY=%HOME_DIR%\venv\Scripts\python.exe"
set "VPYW=%HOME_DIR%\venv\Scripts\pythonw.exe"

if not exist "%VPY%" goto copy
if exist "%APP%\wizard.py" "%VPY%" "%APP%\wizard.py" --quit >nul 2>&1

:copy
robocopy . "%APP%" /MIR /XD .venv __pycache__ tests tests_emulator /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto fail
if exist "%VPY%" "%VPY%" -c "import PySide6.QtWidgets" >nul 2>&1 && goto run

echo Setting up the Astro wizard. This happens only once.
call :findpython
if defined PY goto install
echo Python was not found. Installing Python 3.12 for your user...
winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
call :findpython
if defined PY goto install
echo.
echo Please install Python 3.12 from https://www.python.org/downloads/ and run this file again.
pause
exit /b 1

:install
echo Using %PY%
"%PY%" -m venv --clear "%HOME_DIR%\venv" || goto fail
echo Downloading Qt, about 80 MB. Keep this window open...
"%VPY%" -m pip install --disable-pip-version-check -r requirements.txt || goto fail

:run
powershell -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop') + '\Astro wizard.lnk'); $s.TargetPath = $env:VPYW; $s.Arguments = [char]34 + $env:APP + '\wizard.py' + [char]34; $s.WorkingDirectory = $env:APP; $s.IconLocation = $env:APP + '\assets\icon.ico'; $s.Save()"
if errorlevel 1 echo Could not put his icon on the desktop.
start "" /d "%APP%" "%VPYW%" "%APP%\wizard.py"
echo The wizard is on his way.
popd
exit /b 0

:fail
echo.
echo Something went wrong. Read the messages above and run this file again.
pause
exit /b 1

:findpython
set "PY="
call :try py -3
call :try python
for %%V in (314 313 312 311 310) do call :try "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe"
exit /b 0

:try
if defined PY exit /b 0
for /f "delims=" %%P in ('call %* -c "import sys; sys.version_info >= (3, 10) and print(sys.executable)" 2^>nul') do set "PY=%%P"
exit /b 0
