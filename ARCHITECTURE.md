# Architecture — EduLink Africa

## Vue d'ensemble

```mermaid
flowchart LR
  subgraph Clients
    W[Web Next.js] --- M[Mobile Flutter - à venir]
  end
  W & M -->|HTTPS / JSON / JWT| API[API Django REST /api/v1]
  API --> PG[(PostgreSQL)]
  API --> R[(Redis : cache, file Celery)]
  API --> S3[(Stockage objet : médias, justificatifs privés)]
  API <-->|checkout + webhooks signés| PSP[Agrégateur de paiement agréé]
  API --> SMS[Passerelle SMS / e-mail]
  C[Workers Celery] --> PG & R
```

Monolithe modulaire : une seule base, un seul déploiement, des applications Django à frontières nettes.
Un module ne devient un service que lorsque la charge mesurée le justifie.

## Organisation des dossiers

```
backend/
  config/            settings (12-factor), urls, wsgi, celery
  apps/
    core/            BaseModel (UUID + horodatage), AuditLog, Notification, permissions, validateurs
    accounts/        User, UserRole, OTPCode, Consent
    geo/             Country, City, Commune
    education/       EducationSystem, EducationLevel, Subject
    families/        ParentProfile, StudentProfile
    teachers/        TeacherProfile, Qualification, Verification, Availability, recherche
    bookings/        Booking, TeachingSession, SessionReport, TeacherReview
    payments/        Payment, Commission, Invoice, Refund, Payout, WebhookEvent, providers
    messaging/       Conversation, Message, SafetyReport (messagerie modérée, signalements)
    backoffice/      KPI, vérifications, utilisateurs, retraits, signalements, audit (API d'administration)
  conftest.py        fabriques de test
web/                 Next.js (App Router) — voir web/README.md
docs/                SPECIFICATION.md, API.md, openapi.yaml, DESIGN_SYSTEM.md
.github/workflows/   CI
docker-compose.yml   environnement de développement
```

Convention par application : `models.py` (données + contraintes), `services.py` (règles métier et transitions,
transactionnelles), `serializers.py` (validation d'entrée, forme de sortie), `views.py` (minces : permission → service → réponse).

## Modèle de données (phase 1)

```mermaid
erDiagram
  User ||--o{ UserRole : possède
  User ||--o{ Consent : accorde
  User ||--o| ParentProfile : est
  User ||--o| TeacherProfile : est
  Country ||--o{ City : contient
  City ||--o{ Commune : contient
  Country ||--o{ EducationSystem : définit
  EducationSystem ||--o{ EducationLevel : structure
  ParentProfile ||--o{ StudentProfile : "a pour enfants"
  StudentProfile }o--|| EducationLevel : "est en"
  TeacherProfile }o--o{ Subject : enseigne
  TeacherProfile }o--o{ EducationLevel : couvre
  TeacherProfile }o--o{ Commune : "intervient à"
  TeacherProfile ||--o{ TeacherQualification : détient
  TeacherProfile ||--o{ TeacherVerification : soumet
  TeacherProfile ||--o{ TeacherAvailability : propose
  ParentProfile ||--o{ Booking : demande
  StudentProfile ||--o{ Booking : concerne
  TeacherProfile ||--o{ Booking : reçoit
  Booking ||--|{ TeachingSession : planifie
  TeachingSession ||--o| SessionReport : "donne lieu à"
  Booking ||--o| TeacherReview : "est évaluée par"
  Booking ||--o{ Payment : "est réglée par"
  Payment ||--o| Commission : génère
  Payment ||--o| Invoice : "donne lieu à"
  Payment ||--o{ Refund : "peut être remboursé"
  TeacherProfile ||--o{ Payout : demande
  ParentProfile ||--o{ Conversation : ouvre
  TeacherProfile ||--o{ Conversation : participe
  Conversation ||--o{ Message : contient
  Conversation ||--o{ SafetyReport : "peut être signalée"
  User ||--o{ Notification : reçoit
  User ||--o{ AuditLog : "agit dans"
```

Règles d'intégrité portées par la base (et non par le seul code) :

- `User` : e-mail **ou** téléphone obligatoire (CHECK), chacun unique.
- `Payment` : un seul paiement `succeeded` par réservation (index unique partiel) ; `(payer, idempotency_key)` unique ; `(provider, provider_reference)` unique.
- `Conversation` : un seul fil par couple `(parent, teacher)`.
- `WebhookEvent` : `(provider, event_id)` unique → traitement idempotent des notifications.
- `TeachingSession` : fin > début ; `TeacherAvailability` : fin > début, jour 0-6.
- Clés étrangères financières en `PROTECT` : on ne supprime pas une réservation payée.
- Identifiants UUID partout où un objet est adressable par un utilisateur (pas d'énumération).

Entités du cahier des charges non encore créées (phases 2-4) : School, SchoolMembership, AcademicYear, Classroom,
Curriculum, Chapter, Lesson, LearningResource, Exercise, Question, Answer, Quiz, Assessment, StudentAttempt,
StudentProgress, LearningRecommendation, Subscription, SubscriptionPlan, SupportTicket, AIUsage.

## Décisions d'architecture (ADR)

| # | Décision | Raison | Conséquence |
|---|---|---|---|
| 1 | Monolithe modulaire Django | Équipe réduite, cohérence transactionnelle (réservation ↔ paiement) | Extraction ultérieure possible par application |
| 2 | Authentification OTP + JWT (rotation et liste noire des refresh) | Usage mobile, pas de mot de passe à protéger | Dépendance à une passerelle SMS fiable ; 2FA à ajouter pour les administrateurs |
| 3 | Rôles en table (`UserRole`) et non en champ | Un compte peut être parent et enseignant | Permissions `HasRole(...)` + contrôle de propriété dans chaque queryset |
| 4 | Règles métier dans `services.py`, transitions sous `select_for_update` | Éviter les doubles acceptations / doubles paiements concurrents | Vues minces, règles testables |
| 5 | Abstraction `PaymentProvider` ; sandbox interdite hors DEBUG au démarrage | Indépendance vis-à-vis du prestataire ; « jamais de paiement simulé en production » | Brancher un agrégateur = une classe ; `is_test` marque toute écriture simulée et l'exclut des KPI |
| 6 | Montants et taux figés sur la réservation et la séance | Une modification de tarif ou d'horaire ne doit pas changer une facture | Champs dupliqués assumés |
| 7 | Distance par centre de commune (haversine SQL), sans PostGIS pour l'instant | Aucune adresse privée géocodée ; pas de dépendance GDAL | Précision à la commune ; PostGIS quand la recherche à l'adresse sera requise |
| 8 | Justificatifs dans un stockage privé, servis par une vue authentifiée et journalisée | Pièces d'identité : donnée très sensible | En production : bucket S3 privé + URL présignées courtes |
| 9 | Élève sans compte en phase 1 | Minimisation des données de mineurs | `StudentProfile.user` déjà prévu (nullable) |
| 11 | Messagerie par interrogation périodique (`?after=`), sans WebSocket | Réseaux instables, pas d'infrastructure temps réel à opérer au lancement | Quelques secondes de latence ; Django Channels le jour où l'usage le justifie |
| 10 | pgvector / RAG reportés en phase 4 | Pas de contenu pédagogique validé à indexer aujourd'hui | Image `postgis/postgis` extensible le moment venu |

## Sécurité (état réel)

En place : contrôle d'accès par rôle et par propriété (404 sur les objets d'autrui), limitation de débit globale et
renforcée sur l'OTP, codes OTP hachés (HMAC), validation serveur de toutes les entrées, ORM uniquement (pas de SQL
brut), téléversements filtrés (extension, taille), webhooks authentifiés par HMAC, journal d'audit des actions
sensibles, en-têtes de sécurité et HTTPS forcés hors DEBUG, secrets exclusivement par variables d'environnement,
démarrage refusé sans `DJANGO_SECRET_KEY` en production.

À faire avant production : test d'intrusion externe, analyse du contenu réel des fichiers (type MIME, antivirus),
chiffrement applicatif des champs sensibles (adresse), 2FA administrateurs, politique de rétention et export/suppression
RGPD-like automatisés, sauvegardes et test de restauration, supervision (Sentry, métriques), tests de charge.

## Montée en charge

Sans état côté API (JWT) → réplication horizontale derrière un répartiteur. Index sur les colonnes de filtre de la
recherche et sur `(teacher, status)` / `(parent, status)`. Les paliers 1 000 / 10 000 / 100 000 utilisateurs devront être
**mesurés** (k6 ou Locust) : aucun chiffre de capacité n'est revendiqué à ce stade.
