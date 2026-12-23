!macro customUnInstall
  ${ifNot} ${isUpdated}
    nsExec::Exec `"$SYSDIR\taskkill.exe" /F /T /IM mino-daemon.exe`
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "mino"
    RMDir /r "$LOCALAPPDATA\mino\bin"
  ${endIf}
!macroend
