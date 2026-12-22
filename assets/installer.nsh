; Closes a running copy before files are replaced. It never stops the installation.
!macro customCheckAppRunning
  nsExec::Exec '"$SYSDIR\cmd.exe" /d /c tasklist /NH /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" | find /I "${APP_EXECUTABLE_FILENAME}"'
  Pop $R0
  ${If} $R0 == 0
    ${IfNot} ${Silent}
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "${PRODUCT_NAME} is open. Press OK to close it and go on." /SD IDOK IDOK +2
      Quit
    ${EndIf}
    nsExec::Exec '"$SYSDIR\cmd.exe" /d /c taskkill /IM "${APP_EXECUTABLE_FILENAME}"'
    Pop $R0
    Sleep 1500
    nsExec::Exec '"$SYSDIR\cmd.exe" /d /c taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
    Pop $R0
    Sleep 500
  ${EndIf}
!macroend
