; Instalador do WTeX para Windows (Inno Setup 6). Não compile este arquivo direto: use gera_instalador.py, que monta o "palco"
; (só os arquivos que iriam para o Git), cria gerado.iss (componentes e associações, a partir de componentes.json) e chama o ISCC.
; Instala só para o usuário atual, sem pedir administrador.

#ifndef Versao
  #error Use gera_instalador.py
#endif

#ifdef Teste
  ; versão de ensaio: outra identidade, outra pasta e extensões inventadas, para não encostar nas associações de verdade
  #define Nome "WTeX Teste"
  #define Pref "WTeXTeste"
  #define Ident "{{6E0C1B7A-2F43-4B0B-9C55-7E57E57E0002}"
#else
  #define Nome "WTeX"
  #define Pref "WTeX-Eco"
  #define Ident "{{9C6B6A10-5B0E-4D0F-9E55-0A1F7C2D8E41}"
#endif

[Setup]
AppId={#Ident}
AppName={#Nome}
AppVersion={#Versao}
AppVerName={#Nome} {#VersaoTexto}
AppPublisher={#Autor}
DefaultDirName={autopf}\{#Nome}
DefaultGroupName={#Nome}
DisableDirPage=no
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ChangesAssociations=yes
UsePreviousTasks=yes
InfoBeforeFile=antes.txt
SetupIconFile={#Palco}\WTeX.ico
UninstallDisplayIcon={app}\WTeX.ico
OutputDir=saida
OutputBaseFilename={#Pref}-Setup-{#Versao}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
SetupLogging=yes

[Languages]
Name: "ptbr"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

#include "gerado.iss"

[Files]
Source: "{#Palco}\*"; DestDir: "{app}"; Excludes: "\exemplos\*"; Flags: ignoreversion recursesubdirs createallsubdirs
; os exemplos podem ter sido editados pela pessoa: não são sobrescritos numa atualização nem apagados na desinstalação
Source: "{#Palco}\exemplos\*"; DestDir: "{app}\exemplos"; Flags: onlyifdoesntexist uninsneveruninstall recursesubdirs createallsubdirs
; a marca de "versão instalada": os dados passam a ficar em %LOCALAPPDATA%\WTeX (app\caminhos.py)
Source: "instalado.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "arquivo_wtex.ico"; DestDir: "{app}"; Flags: ignoreversion

[Tasks]
Name: "atalho"; Description: "Criar um atalho na área de trabalho"; Flags: unchecked

[Icons]
Name: "{autoprograms}\{#Nome}\{#Nome}"; Filename: "{app}\ambiente\Scripts\pythonw.exe"; Parameters: """{app}\app\servidor.py"""; WorkingDir: "{app}\app"; IconFilename: "{app}\WTeX.ico"
Name: "{autoprograms}\{#Nome}\Reparar ou acrescentar recursos"; Filename: "{code:PythonDoPC}"; Parameters: """{app}\empacotamento\windows\prepara_ambiente.py"" --raiz ""{app}"""; WorkingDir: "{app}"; IconFilename: "{app}\WTeX.ico"
Name: "{autoprograms}\{#Nome}\Desinstalar {#Nome}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#Nome}"; Filename: "{app}\ambiente\Scripts\pythonw.exe"; Parameters: """{app}\app\servidor.py"""; WorkingDir: "{app}\app"; IconFilename: "{app}\WTeX.ico"; Tasks: atalho

[Run]
Filename: "{app}\ambiente\Scripts\pythonw.exe"; Parameters: """{app}\app\servidor.py"""; WorkingDir: "{app}\app"; Description: "Abrir o {#Nome} agora"; Flags: nowait postinstall skipifsilent; Check: AmbientePronto
Filename: "ms-settings:defaultapps"; Description: "Abrir os Aplicativos padrão do Windows (para escolher o {#Nome} como padrão dos arquivos)"; Flags: shellexec postinstall skipifsilent unchecked nowait; Check: TemAssociacao

[UninstallDelete]
; só o que o próprio WTeX cria na pasta do programa; os dados da pessoa (%LOCALAPPDATA%\WTeX) e os exemplos ficam
Type: filesandordirs; Name: "{app}\ambiente"
Type: filesandordirs; Name: "{app}\app\libs"
Type: filesandordirs; Name: "{app}\app\__pycache__"
Type: filesandordirs; Name: "{app}\app\lrender\__pycache__"
Type: filesandordirs; Name: "{app}\app\wgeo_py\__pycache__"
Type: filesandordirs; Name: "{app}\texanalyst\app\__pycache__"
Type: filesandordirs; Name: "{app}\empacotamento\windows\__pycache__"
Type: files; Name: "{app}\instalacao.log"
Type: files; Name: "{app}\componentes_instalados.json"
Type: dirifempty; Name: "{app}"

[Code]
var
  Achado: TOutputMsgMemoWizardPage;
  PyExe, PyVer: String;

function TentaPython(Raiz: Integer; Chave, Ver: String): Boolean;
var
  S: String;
begin
  Result := False;
  if RegQueryStringValue(Raiz, Chave + '\' + Ver + '\InstallPath', 'ExecutablePath', S) and FileExists(S) then
    Result := True
  else if RegQueryStringValue(Raiz, Chave + '\' + Ver + '\InstallPath', '', S) and FileExists(AddBackslash(S) + 'python.exe') then
  begin
    S := AddBackslash(S) + 'python.exe';
    Result := True;
  end;
  if Result then
  begin
    PyExe := S;
    PyVer := Ver;
  end;
end;

{ procura o Python no Registro. Ordem: 3.12, 3.11, 3.10 (têm todas as bibliotecas) e só depois as mais novas }
function AchaPython: Boolean;
var
  Versoes: TStringList;
  I: Integer;
  V, Dado: String;
begin
  Dado := ExpandConstant('{param:PYTHON|}');
  if (Dado <> '') and FileExists(Dado) then
  begin
    PyExe := Dado;
    PyVer := '(indicado)';
    Result := True;
    Exit;
  end;
  Result := False;
  Versoes := TStringList.Create;
  Versoes.CommaText := '3.12,3.11,3.10,3.13,3.14';
  for I := 0 to Versoes.Count - 1 do
  begin
    V := Versoes[I];
    if TentaPython(HKCU, 'SOFTWARE\Python\PythonCore', V) or TentaPython(HKLM, 'SOFTWARE\Python\PythonCore', V) or
       (IsWin64 and TentaPython(HKLM64, 'SOFTWARE\Python\PythonCore', V)) then
    begin
      Result := True;
      Break;
    end;
  end;
  Versoes.Free;
end;

function PythonDoPC(Param: String): String;
begin
  Result := PyExe;
end;

function AchaPrograma(Nome: String; Outros: array of String): String;
var
  I: Integer;
begin
  Result := FileSearch(Nome, GetEnv('PATH'));
  if Result <> '' then Exit;
  for I := 0 to GetArrayLength(Outros) - 1 do
    if FileExists(ExpandConstant(Outros[I])) then
    begin
      Result := ExpandConstant(Outros[I]);
      Exit;
    end;
end;

function AchaTexLive: String;
var
  R: TFindRec;
begin
  Result := '';
  if FindFirst('C:\texlive\*', R) then
  try
    repeat
      if FileExists('C:\texlive\' + R.Name + '\bin\windows\pdflatex.exe') then
        Result := 'C:\texlive\' + R.Name + '\bin\windows\pdflatex.exe';
    until not FindNext(R);
  finally
    FindClose(R);
  end;
end;

{ o winget (gerenciador de pacotes do Windows 10/11); vazio se não existir }
function AchaWinget: String;
begin
  Result := FileSearch('winget.exe', GetEnv('PATH'));
  if (Result = '') and FileExists(ExpandConstant('{localappdata}\Microsoft\WindowsApps\winget.exe')) then
    Result := ExpandConstant('{localappdata}\Microsoft\WindowsApps\winget.exe');
end;

{ roda o winget numa janela visível (o usuário acompanha); True se terminou sem erro }
function RodaWinget(Pacote: String): Boolean;
var
  Codigo: Integer;
begin
  Result := Exec(AchaWinget, 'install -e --id ' + Pacote + ' --accept-package-agreements --accept-source-agreements', '', SW_SHOWNORMAL, ewWaitUntilTerminated, Codigo)
            and (Codigo = 0);
end;

function InitializeSetup: Boolean;
var
  Codigo: Integer;
begin
  Result := AchaPython;
  if not Result then
  begin
    if AchaWinget <> '' then
    begin
      if SuppressibleMsgBox('O WTeX precisa do Python 3.10 ou mais novo, e não o encontrei neste computador.' + #13#10#13#10 +
          'Posso baixar e instalar o Python 3.12 agora pelo winget (o gerenciador de pacotes do Windows), só para o seu usuário. ' +
          'Uma janela preta mostra o andamento.' + #13#10#13#10 + 'Instalar o Python 3.12 agora?', mbConfirmation, MB_YESNO, IDNO) = IDYES then
      begin
        if RodaWinget('Python.Python.3.12') then Result := AchaPython;
        if not Result then
          SuppressibleMsgBox('A instalação do Python não terminou. Instale o Python 3.12 em python.org e abra este instalador de novo.', mbError, MB_OK, IDOK);
      end;
    end
    else if SuppressibleMsgBox('O WTeX precisa do Python 3.10 ou mais novo, e não o encontrei neste computador.' + #13#10#13#10 +
        'Recomendado: o Python 3.12, do site oficial (python.org). Depois de instalá-lo, abra este instalador de novo.' + #13#10#13#10 +
        'Abrir a página de download agora?', mbConfirmation, MB_YESNO, IDNO) = IDYES then
      ShellExec('open', 'https://www.python.org/downloads/windows/', '', '', SW_SHOWNORMAL, ewNoWait, Codigo);
  end;
end;

var
  BotaoMiktex: TNewButton;
  Avisos: TNewStaticText;

procedure AtualizaAchado;
var
  Latex, Ff, T: String;
begin
  Latex := AchaPrograma('pdflatex.exe', ['{localappdata}\Programs\MiKTeX\miktex\bin\x64\pdflatex.exe', '{commonpf}\MiKTeX\miktex\bin\x64\pdflatex.exe']);
  if Latex = '' then Latex := AchaTexLive;
  Ff := AchaPrograma('ffmpeg.exe', ['{commonappdata}\chocolatey\bin\ffmpeg.exe', '{localappdata}\Microsoft\WinGet\Links\ffmpeg.exe', 'C:\ffmpeg\bin\ffmpeg.exe']);
  T := 'PYTHON: encontrado, versão ' + PyVer + #13#10 + '  ' + PyExe + #13#10;
  if (PyVer = '3.13') or (PyVer = '3.14') then
    T := T + '  Atenção: com esta versão, o OCR pode não ser instalado. O Python 3.12 evita o problema.' + #13#10;
  T := T + #13#10;
  if Latex <> '' then
    T := T + 'LATEX: encontrado' + #13#10 + '  ' + Latex + #13#10
  else
    T := T + 'LATEX: NÃO encontrado' + #13#10 + '  O WTeX abre e edita sem ele, mas não gera PDF. Instale o MiKTeX (miktex.org) ou o TeX Live (tug.org/texlive).' + #13#10;
  T := T + #13#10;
  if Ff <> '' then
    T := T + 'FFMPEG (vídeos): encontrado' + #13#10 + '  ' + Ff + #13#10
  else
    T := T + 'FFMPEG (vídeos): NÃO encontrado' + #13#10 + '  Só é preciso para gerar vídeos no LRender (ffmpeg.org).' + #13#10;
  T := T + #13#10 + 'Ao clicar em Instalar, as bibliotecas dos recursos escolhidos são baixadas pelo pip (é preciso internet; pode demorar).' + #13#10 +
       'O que o seu Python já tem não é baixado de novo.';
  Achado.RichEditViewer.Lines.Text := T;
  BotaoMiktex.Visible := (Latex = '') and (AchaWinget <> '');
  Avisos.Visible := BotaoMiktex.Visible;
end;

procedure ClicaMiktex(Sender: TObject);
begin
  if SuppressibleMsgBox('Vou baixar e instalar o MiKTeX (a distribuição LaTeX, algumas centenas de MB) pelo winget. ' +
      'Uma janela preta mostra o andamento e o Windows pode pedir permissão.' + #13#10#13#10 + 'Instalar o MiKTeX agora?', mbConfirmation, MB_YESNO, IDNO) <> IDYES then Exit;
  if not RodaWinget('MiKTeX.MiKTeX') then
    SuppressibleMsgBox('A instalação do MiKTeX não terminou. Você pode instalá-lo depois em miktex.org; o WTeX funciona sem ele, mas não gera PDF.', mbError, MB_OK, IDOK);
  AtualizaAchado;
end;

procedure InitializeWizard;
begin
  Achado := CreateOutputMsgMemoPage(wpSelectTasks, 'O que já existe neste computador',
    'O instalador procurou os programas de que o WTeX precisa.', 'Nada abaixo é instalado por este instalador, exceto as bibliotecas do Python.', '');
  Achado.RichEditViewer.Height := Achado.Surface.Height - ScaleY(40);
  BotaoMiktex := TNewButton.Create(Achado);
  BotaoMiktex.Parent := Achado.Surface;
  BotaoMiktex.Caption := 'Baixar e instalar o MiKTeX (winget)';
  BotaoMiktex.Width := ScaleX(240);
  BotaoMiktex.Height := ScaleY(24);
  BotaoMiktex.Left := 0;
  BotaoMiktex.Top := Achado.Surface.Height - ScaleY(28);
  BotaoMiktex.OnClick := @ClicaMiktex;
  Avisos := TNewStaticText.Create(Achado);
  Avisos.Parent := Achado.Surface;
  Avisos.Caption := 'Opcional: sem LaTeX o WTeX não gera PDF.';
  Avisos.Left := ScaleX(250);
  Avisos.Top := Achado.Surface.Height - ScaleY(23);
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = Achado.ID then AtualizaAchado;
end;

{ não instalar por cima de uma pasta que já tem outras coisas (por exemplo, a pasta do projeto): a desinstalação apagaria o que não é do instalador }
function PastaSegura(P: String): Boolean;
var
  R: TFindRec;
  Vazia: Boolean;
begin
  if FileExists(AddBackslash(P) + 'instalado.json') then
  begin
    Result := True;
    Exit;
  end;
  Vazia := True;
  if FindFirst(AddBackslash(P) + '*', R) then
  try
    repeat
      { exemplos\ pode ter sobrado de uma desinstalação anterior }
      if (R.Name <> '.') and (R.Name <> '..') and (CompareText(R.Name, 'exemplos') <> 0) and (CompareText(R.Name, 'modelos_ocr') <> 0) then Vazia := False;
    until not FindNext(R);
  finally
    FindClose(R);
  end;
  Result := Vazia;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if (CurPageID = wpSelectDir) and not PastaSegura(WizardDirValue) then
  begin
    SuppressibleMsgBox('Escolha uma pasta vazia (ou a de uma instalação do WTeX). A pasta escolhida já tem outros arquivos.', mbError, MB_OK, IDOK);
    Result := False;
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if not PastaSegura(ExpandConstant('{app}')) then
    Result := 'A pasta escolhida já tem outros arquivos. Escolha uma pasta vazia ou a de uma instalação do WTeX.';
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Param: String;
  Codigo: Integer;
begin
  if CurStep <> ssPostInstall then Exit;
  if ExpandConstant('{param:SEMDEPENDENCIAS|0}') = '1' then Exit;
  Param := '"' + ExpandConstant('{app}\empacotamento\windows\prepara_ambiente.py') + '" --raiz "' + ExpandConstant('{app}') +
           '" --componentes "' + WizardSelectedComponents(False) + '"';
  if WizardSilent then Param := Param + ' --sem-pausa';
  WizardForm.StatusLabel.Caption := 'Preparando o Python e baixando as bibliotecas (acompanhe na janela preta)…';
  if not Exec(PyExe, Param, ExpandConstant('{app}'), SW_SHOWNORMAL, ewWaitUntilTerminated, Codigo) or (Codigo <> 0) then
    SuppressibleMsgBox('O WTeX foi copiado, mas parte das bibliotecas não foi instalada.' + #13#10#13#10 +
      'Veja o arquivo instalacao.log na pasta do programa e use "Reparar ou acrescentar recursos" no menu Iniciar.', mbError, MB_OK, IDOK);
end;

function AmbientePronto: Boolean;
begin
  Result := FileExists(ExpandConstant('{app}\ambiente\Scripts\pythonw.exe'));
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if (CurUninstallStep = usPostUninstall) and not UninstallSilent then
    SuppressibleMsgBox('O programa foi removido.' + #13#10#13#10 + 'Os seus dados continuam em ' + ExpandConstant('{localappdata}\WTeX') +
      ' e os exemplos (com o que você tiver editado) continuam na pasta onde o programa estava. Apague-os à mão se não quiser guardar.', mbInformation, MB_OK, IDOK);
end;

{ extensão sem dono (ou já nossa): só então o WTeX vira o programa dela }
function SemDono(Ext, NossoId: String): Boolean;
var
  S: String;
begin
  Result := not RegQueryStringValue(HKCR, Ext, '', S) or (S = '') or (CompareText(S, NossoId) = 0);
end;
