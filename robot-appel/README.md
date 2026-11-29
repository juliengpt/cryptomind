# Robot de rappel OuvreBox, étape 1

Conversation vocale dans le navigateur, sans téléphone. Aucune dépendance npm, Node 22 ou plus.
Conception : `docs/superpowers/specs/2026-11-24-robot-appel-design.md`.

## Mise en route

1. Créer un compte ElevenLabs et une clé API limitée aux agents et à la lecture des voix.
2. Copier `.env.example` en `.env` et y mettre la clé. Ce fichier est exclu de Git.
3. `npm run voix`, puis reporter l'identifiant choisi dans `ELEVENLABS_VOIX`.
4. `npm run agent` crée le robot. À relancer après chaque changement de `lib/script.js`.
5. `npm run essai`, puis ouvrir http://127.0.0.1:4173 dans Chrome, avec un casque.

`npm test` lance les tests.

## À savoir

- Les essais sont enregistrés dans `essais/`, exclu de Git.
- Le contrôle automatique est un filet : relire aussi les transcriptions.
- `lib/script.js` ne contient que des faits tirés des conditions publiées. Les modifier ensemble.
- Pas d'appel téléphonique dans cette étape, et aucun vrai prospect.
