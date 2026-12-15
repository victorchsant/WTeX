@echo off
rem WTeX - instala as bibliotecas necessarias. Precisa do Python 3.10 ou mais novo e de internet.
rem Se faltar o Python, oferece instala-lo pelo winget (o gerenciador de pacotes do Windows 10/11).
chcp 65001 >nul
cd /d "%~dp0"
set "PY=python"
where python >nul 2>nul
if errorlevel 1 (
  where py >nul 2>nul
  if not errorlevel 1 (set "PY=py -3") else goto sempython
)
%PY% -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
if errorlevel 1 goto sempython
goto temPython

:sempython
echo.
echo Nao encontrei o Python 3.10 ou mais novo.
where winget >nul 2>nul
if errorlevel 1 (
  echo Instale em https://www.python.org/downloads/ marcando "Add Python to PATH" e rode este arquivo de novo.
  pause
  exit /b 1
)
echo Posso instalar o Python 3.12 agora pelo winget (so para o seu usuario, sem administrador).
choice /c SN /n /m "Instalar o Python 3.12? [S/N] "
if errorlevel 2 (
  echo Certo. Instale o Python em https://www.python.org/downloads/ e rode este arquivo de novo.
  pause
  exit /b 1
)
winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
if errorlevel 1 (
  echo A instalacao do Python falhou. Instale em https://www.python.org/downloads/ e rode este arquivo de novo.
  pause
  exit /b 1
)
echo.
echo Python instalado. FECHE esta janela e rode instalar.bat de novo (o Windows so enxerga o Python em janelas novas).
pause
exit /b 0

:temPython
where pdflatex >nul 2>nul
if errorlevel 1 (
  echo.
  echo Aviso: nao achei o LaTeX ^(pdflatex^). Para compilar e gerar o PDF, instale o MiKTeX: https://miktex.org/download
  echo ou, pelo winget:  winget install MiKTeX.MiKTeX
  echo Pode continuar: o editor abre sem ele.
)
echo.
echo Instalando as bibliotecas do editor...
%PY% -m pip install -r requirements.txt
if errorlevel 1 goto erro
echo Instalando a janela do programa...
%PY% -m pip install --upgrade --target "app\libs" -r requirements-janela.txt
if errorlevel 1 goto erro
echo.
echo Pronto. Abra com iniciar.bat
echo Recursos opcionais: python -m pip install -r requirements-opcionais.txt  (ou so as linhas que quiser)
pause
exit /b 0
:erro
echo.
echo A instalacao falhou. Confira a internet e a mensagem acima.
pause
exit /b 1
