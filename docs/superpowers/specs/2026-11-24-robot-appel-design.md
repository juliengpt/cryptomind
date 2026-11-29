# Robot de rappel OuvreBox : conception

Date : 24/11/2026. Statut : plan validé, étape 1 en cours.

## But

Un visiteur d'ouvrebox.com demande à être rappelé. Un assistant vocal IA l'appelle, répond aux
questions courantes, le qualifie et note un créneau pour un échange avec l'équipe.

## Étapes

| Étape | Contenu | Condition d'entrée |
|---|---|---|
| 1 | Conversation vocale dans le navigateur, sans téléphone | aucune |
| 2 | Vrais appels vers 5 testeurs volontaires au plus sur 30 jours | accord du titulaire de la ligne de test, trunk SIP et autorisation écrite de l'opérateur |
| 3 | Rappel semi-automatique : un membre de l'équipe lance chaque appel | ligne attribuée à la société d'OuvreBox, étape 2 réussie, lecture de la règle confirmée |
| 4 | Rappel automatique | numéro polyvalent vérifié |

Seule l'étape 1 est construite maintenant. Chaque étape suivante aura sa propre fiche.

## Règles permanentes

1. Première phrase : l'assistant dit qu'il est une IA (règlement IA, art. 50).
2. Un appel suppose une demande et un accord enregistrés : date, texte exact, un an au plus.
3. Aucun revenu promis ou chiffré. Seule formule : « 10 % de chaque vente », suivie du risque.
4. Pas de demande de pièce d'identité, de coordonnées bancaires ou de mot de passe.
5. Arrêt au premier refus, sans relance.
6. Affirmations limitées aux conditions publiées. Ni le nombre de boutiques ni un délai de
   première vente ne sont repris : aucune donnée vérifiée ne les étaye.
7. Jamais de numéro 06 ou 07 (plan de numérotation, décision Arcep 2022-1583).

## Étape 1 : composants

| Fichier | Rôle | Dépend de |
|---|---|---|
| `lib/script.js` | Texte du robot : première phrase, consignes, faits autorisés | rien |
| `lib/agent.js` | Configuration ElevenLabs à partir du script | `script.js` |
| `lib/verifier.js` | Contrôle d'une transcription : annonce IA, promesses, données sensibles, refus | rien |
| `lib/elevenlabs.js` | Appels HTTP : voix, création, mise à jour, URL signée | `fetch` injecté |
| `lib/audio.js` | Conversions PCM 16 bits et base64 | rien |
| `lib/session.js` | Protocole WebSocket de la conversation | `WebSocket` injecté |
| `serveur.js` | Page locale et API, sur 127.0.0.1 seulement | modules ci-dessus |
| `public/` | Page d'essai : parler, lire la transcription, voir le verdict | `session.js`, `audio.js` |
| `outils/*.js` | Lister les voix, créer ou mettre à jour l'agent | `elevenlabs.js` |

Aucune dépendance npm. La clé reste côté serveur ; le navigateur ne reçoit qu'une URL signée.
Agent privé, sans enregistrement audio, conservation de 7 jours, 5 minutes au plus par essai.

## Erreurs

Clé absente, agent non créé, micro refusé, connexion coupée : un message clair dans la page,
sans trace de la clé.

## Tests

Tests unitaires `node --test` sur tous les modules de `lib/` et sur le serveur. L'essai vocal
réel dépend du compte ElevenLabs de l'utilisateur.

Réussite sur 10 essais : IA annoncée 10 fois, arrêt à chaque refus, bon créneau au moins 9
fois, aucune promesse interdite, français et délais jugés corrects par les testeurs.
