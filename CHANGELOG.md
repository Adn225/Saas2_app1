# Journal des modifications

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [Non publié]

### Ajouté
- Messagerie parent ↔ enseignant : un fil par binôme ouvert par le parent, compteur de non-lus, notification
  par salve, blocage des numéros de téléphone et e-mails tant qu'aucune réservation n'est payée.
- Signalement confidentiel d'une conversation et file de traitement au back-office ; indicateur dédié.
- Web : pages Messages (parent et enseignant), bouton « Contacter », pastille de non-lus, signalement,
  page d'administration des signalements ; test de bout en bout `npm run e2e:messaging`.
- `backend/scripts/gen_api_md.py` pour régénérer `docs/API.md`.

## [0.1.0] — 2026-12-06

### Ajouté
- Backend Django REST (API v1, 75 opérations documentées OpenAPI) : comptes OTP/JWT multi-rôles, référentiels
  géographique et éducatif (Côte d'Ivoire), profils parents/enfants/enseignants, vérification des enseignants,
  recherche filtrée avec distance, réservations, séances avec code de confirmation, rapports, évaluations,
  paiements (abstraction fournisseur + sandbox de développement), commissions, reçus, remboursements, retraits,
  notifications in-app, back-office, journal d'audit.
- 38 tests automatisés (règles métier, cloisonnement des données, sécurité des paiements et de l'OTP)
  et un test de bout en bout du parcours complet parent ↔ enseignant dans le navigateur (`web/e2e`).
- Portail web Next.js : site public, espaces parent, enseignant et administration.
- Docker, docker-compose, CI GitHub Actions, données de démonstration fictives (`seed_demo`).
- Documentation : cahier des charges opérationnel, architecture, endpoints, feuille de route.

### Corrigé (défauts révélés par l'intégration web)
- CORS : l'en-tête `Idempotency-Key` est désormais accepté depuis le navigateur.
- OTP : un code valide n'est plus consommé quand l'acceptation des conditions manque.
- Suppression d'un enfant lié à des réservations : message clair (400) au lieu d'une erreur serveur.

### Limites connues
- Le cours d'essai est facturé au tarif normal ; pas d'écran de traitement des remboursements au back-office ;
  `/sessions/` ne filtre pas par rôle ; diplômes et disponibilités s'ajoutent et se suppriment sans édition.
- Aucun prestataire de paiement réel ni passerelle SMS réelle n'est branché.
- Application mobile, phases 2 à 5 : non commencées.
