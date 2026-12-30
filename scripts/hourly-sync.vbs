Option Explicit

Dim fso, scriptDir, psScript, shell, cmd, exitCode
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psScript = fso.BuildPath(scriptDir, "hourly-sync.ps1")

cmd = "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File """ & psScript & """"

Set shell = CreateObject("WScript.Shell")
exitCode = shell.Run(cmd, 0, True)
WScript.Quit exitCode
