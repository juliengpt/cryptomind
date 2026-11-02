' Lance run-pub-review.bat sans afficher de fenetre.
' Le 0 du troisieme argument de Run est ce qui masque la console : une tache
' planifiee a la minute qui ouvre une fenetre visible rend la machine inutilisable.
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dossier = fso.GetParentFolderName(WScript.ScriptFullName)
shell.Run """" & dossier & "\run-pub-review.bat""", 0, False
