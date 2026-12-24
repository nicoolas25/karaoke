# À vous de chanter

Karaoké d'entraînement : la musique (YouTube) et les paroles (LRCLIB) s'arrêtent, à vous de trouver la suite.

    npm install
    npm run dev     # http://localhost:5173
    npm test
    npm run build   # site statique dans dist/

Aucune parole n'est stockée dans le code : elles sont téléchargées dans le navigateur, qui garde aussi votre liste de chansons.
La page doit être servie en HTTP(S) ; ouverte comme fichier, YouTube refuse la lecture (erreur 153).
