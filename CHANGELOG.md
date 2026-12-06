# Journal des modifications

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [0.1.0] — 2026-12-06

### Ajouté
- Backend Django REST (API v1, 75 opérations documentées OpenAPI) : comptes OTP/JWT multi-rôles, référentiels
  géographique et éducatif (Côte d'Ivoire), profils parents/enfants/enseignants, vérification des enseignants,
  recherche filtrée avec distance, réservations, séances avec code de confirmation, rapports, évaluations,
  paiements (abstraction fournisseur + sandbox de développement), commissions, reçus, remboursements, retraits,
  notifications in-app, back-office, journal d'audit.
- 38 tests automatisés (règles métier, cloisonnement des données, sécurité des paiements et de l'OTP).
- Portail web Next.js : site public, espaces parent, enseignant et administration.
- Docker, docker-compose, CI GitHub Actions, données de démonstration fictives (`seed_demo`).
- Documentation : cahier des charges opérationnel, architecture, endpoints, feuille de route.

### Limites connues
- Aucun prestataire de paiement réel ni passerelle SMS réelle n'est branché.
- Application mobile, messagerie, phases 2 à 5 : non commencées.
