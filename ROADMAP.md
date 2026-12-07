# Feuille de route

## Phase 1 — MVP Marketplace
- [x] Authentification OTP, multi-rôles, consentements
- [x] Profils parents / enfants / enseignants
- [x] Vérification des enseignants (pièces privées, décision humaine)
- [x] Recherche et filtrage (liste)
- [x] Réservation, calendrier de disponibilités, anti-chevauchement
- [x] Paiement : architecture, idempotence, webhooks, commission, reçus (**sandbox**)
- [x] Séances, code de confirmation, rapports, évaluations
- [x] Back-office (KPI, vérifications, utilisateurs, retraits, audit)
- [x] Portail web (parent, enseignant, administration)
- [ ] **Agrégateur de paiement réel** (prérequis : contrat + clés) — bloquant pour la mise en production
- [ ] **Passerelle SMS réelle** pour l'OTP — bloquant
- [ ] Application mobile Flutter (Android d'abord)
- [x] Messagerie parent ↔ enseignant modérée (texte, signalements)
- [ ] Messagerie : pièces jointes, temps réel, messagerie parent ↔ établissement
- [ ] Carte des résultats, abonnement mensuel, devis, recherche de remplaçant
- [ ] Connexion Google / Apple, 2FA, gestion des appareils
- [ ] Notifications push / SMS / e-mail, rappels de séance (Celery beat)
- [ ] Stockage S3, Sentry, sauvegardes, tests de charge, audit de sécurité, validation juridique (ARTCI)

## Phase 2 — Ressources pédagogiques
Programmes (CMS versionné et validé), bibliothèque, exercices, QCM, corrigés, examens blancs (CEPE, BEPC, Bac),
progression, compte élève, gamification non addictive, abonnements Premium (moteur de tarification).

## Phase 3 — Établissements
Multi-tenant (isolation par établissement), portail, classes, imports CSV/Excel, devoirs, notes, bulletins,
absences, annonces, statistiques, API d'interopérabilité.

## Phase 4 — Intelligence artificielle
Couche d'abstraction fournisseur, RAG sur contenus validés (pgvector), assistant élève avec garde-fous mineurs,
assistant enseignant, matching explicable, quotas, suivi des coûts, cache.

## Phase 5 — Expansion
Nouveaux pays et systèmes éducatifs (données, pas code), multilingue, visioconférence, intégrations, contrôle parental (facultatif, sous consentement).
