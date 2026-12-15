@echo off
rem WTeX - abre o programa numa janela propria (sem console).
rem Usa, nesta ordem: o ambiente da propria pasta (ambiente\, criado pelo instalador), o da pasta antiga do TexAnalyst ao lado,
rem e por ultimo o pythonw do sistema.
cd /d "%~dp0app"
set "PY=%~dp0ambiente\Scripts\pythonw.exe"
if not exist "%PY%" set "PY=%~dp0..\Leitor de Enunciados\ambiente\Scripts\pythonw.exe"
if exist "%PY%" (
  start "" "%PY%" servidor.py %*
) else (
  start "" pythonw servidor.py %*
)
