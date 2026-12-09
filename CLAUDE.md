> Hiérarchie : hérite de C:\dev\claude\CLAUDE.md et C:\dev\claude\oscardcstudio\CLAUDE.md

# Sessions Atlas

Outil de visualisation cross-conversations pour Claude Code (scan de `~/.claude/projects/` vers `atlas.html`). Lancer : `start.bat` ; inventaire des fichiers : [llms.txt](llms.txt) ; commandes : [README.md](README.md).

## Règles
- `generate-atlas.mjs` et `server.mjs` : zéro dépendance, built-ins Node uniquement. Ne pas ajouter de package à la racine.
- `webui/` est un fork de sugyan/claude-code-webui : ses dépendances vivent dans `webui/backend` et `webui/frontend`, jamais à la racine.
- `atlas.html` et `atlas-index.json` sont générés et non versionnés.
- Chemin hardcodé `META_ROOT = 'C:/dev/claude'` dans `generate-atlas.mjs` et `server.mjs` : l'adapter dans les deux si la racine change.

## Détection
- Session bloquante : le dernier tour est un texte `assistant` ou un appel `AskUserQuestion` / `ExitPlanMode` (Claude attend Oscar). Un autre appel d'outil ou un `tool_result` après ce texte = Claude travaille encore. Côté Oscar, seuls les vrais messages texte comptent (CRLF et injections de hooks filtrés, messages `isSidechain` ignorés).
- Agent actif : un `tool_use` de type `Agent` sans `tool_result` correspondant. Reset sur les sessions `stale` (> 12 h).

## Tâches = Beads
Les tâches restantes vivent dans Beads (`bd ready`, `bd list`), pas dans un fichier de notes. Une tâche finie : `bd close <id>`.
