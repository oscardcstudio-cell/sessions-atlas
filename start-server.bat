@echo off
:: Sous Windows, demarre le serveur local d'Atlas sur le port 5199, qui sert la page et la regenere en arriere-plan a chaque visite.
:: Lancer : .\start-server.bat
cd /d "C:\dev\claude\oscardcstudio\sessions-atlas"
echo Demarrage Atlas server...
node server.mjs
