@echo off
:: Sous Windows, regenere la page Atlas a partir des sessions Claude recentes, puis l'ouvre dans le navigateur par defaut.
:: Lancer : .\open-atlas.bat
cd /d "C:\dev\claude\oscardcstudio\sessions-atlas"
echo Regeneration Atlas...
node generate-atlas.mjs
echo OK — ouverture dans le navigateur...
start "" "atlas.html"
