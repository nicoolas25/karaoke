# À vous de chanter

Karaoké d'entraînement : la musique (YouTube) et les paroles (LRCLIB) s'arrêtent, à vous de trouver la suite.

    npm install
    npm run dev     # http://localhost:5173
    npm test
    npm run build   # site statique dans dist/

La liste des chansons et leur nombre de passages viennent du [wiki Fandom NOPLP](https://n-oubliez-pas-les-paroles.fandom.com/fr/) (CC BY-SA), lu chaque lundi. Les passages d'avant mai 2026 (`data/passages-anterieurs.json`) ont été comptés par [noplp-stats](https://github.com/MickaelFontes/noplp-stats). `catalogue.json` en est dérivé et reste sous CC BY-SA.

`data/videos.json` associe une vidéo YouTube (et sa durée) aux chansons de la liste. Pour en ajouter une : `"titre|artiste": ["identifiant", secondes]`, suivi de `true` si les paroles sont à caler à la main.

`data/themes.json` associe chaque thème proposé dans l'émission à ses paires de chansons, d'après les pages mensuelles du même wiki (CC BY-SA).

`data/calages.json` garde les calages faits à la main. Pour y ajouter ceux d'une sauvegarde exportée depuis l'application : `node scripts/calages.mjs sauvegarde.json`. Ses scores et son historique ne sont pas repris.

Par défaut, le texte affiché et corrigé est celui de l'émission, lu page par page sur le wiki par le navigateur, puis posé sur les temps de LRCLIB (`src/align.ts`).

Aucune parole n'est stockée dans le code : elles sont téléchargées dans le navigateur, qui garde aussi votre liste de chansons.
La page doit être servie en HTTP(S) ; ouverte comme fichier, YouTube refuse la lecture (erreur 153).
