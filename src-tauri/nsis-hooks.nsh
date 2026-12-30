; Ícone novo garantido no atalho (v1.2.1).
; O atalho da área de trabalho continuava com o ícone antigo mesmo
; desinstalando a versão anterior: atalho velho do usuário (instalação
; perUser antiga) sobrevivia e o Windows guarda o ícone pelo caminho.
; Contorno: executável com nome novo (AstraViewApp.exe, via mainBinaryName),
; ícone versionado instalado junto (astraview-icone-1.2.1.ico) e este hook
; apaga atalhos antigos e recria os que existirem apontando para o ícone novo.

!macro NSIS_HOOK_POSTINSTALL
  ; Remove o executável antigo se a instalação foi por cima de uma versão
  ; anterior (o novo se chama AstraViewApp.exe).
  Delete "$INSTDIR\AstraView.exe"

  ; Atalho antigo do usuário atual (sobra de instalação perUser antiga):
  ; apaga para não ficar um atalho com ícone velho ao lado do novo.
  SetShellVarContext current
  Delete "$DESKTOP\AstraView.lnk"
  Delete "$SMPROGRAMS\AstraView.lnk"
  SetShellVarContext all

  ; Se o atalho público existe (caixinha marcada na instalação), recria
  ; apontando para o executável novo e para o arquivo de ícone versionado.
  IfFileExists "$DESKTOP\AstraView.lnk" 0 +3
    Delete "$DESKTOP\AstraView.lnk"
    CreateShortcut "$DESKTOP\AstraView.lnk" "$INSTDIR\AstraViewApp.exe" "" "$INSTDIR\astraview-icone-1.2.1.ico" 0
  IfFileExists "$SMPROGRAMS\AstraView.lnk" 0 +3
    Delete "$SMPROGRAMS\AstraView.lnk"
    CreateShortcut "$SMPROGRAMS\AstraView.lnk" "$INSTDIR\AstraViewApp.exe" "" "$INSTDIR\astraview-icone-1.2.1.ico" 0
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  SetShellVarContext current
  Delete "$DESKTOP\AstraView.lnk"
  Delete "$SMPROGRAMS\AstraView.lnk"
  SetShellVarContext all
  Delete "$DESKTOP\AstraView.lnk"
  Delete "$SMPROGRAMS\AstraView.lnk"
!macroend
