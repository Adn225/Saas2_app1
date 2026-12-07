# EduLink Africa

Plateforme éducative pour la Côte d'Ivoire, conçue pour s'étendre à l'Afrique francophone : mise en relation
parents ↔ enseignants vérifiés, réservation, paiement, suivi des séances — socle d'un futur écosystème
(ressources pédagogiques, établissements, IA).

**État : MVP Marketplace (phase 1), version 0.1.0.** Ce qui est livré, partiel ou planifié est détaillé sans
ambiguïté dans [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md) et [`ROADMAP.md`](ROADMAP.md).

> ⚠️ Non prêt pour la production : le paiement fonctionne uniquement avec un prestataire **sandbox** de
> développement, et les codes OTP ne sont pas envoyés par SMS réel. Voir « Prérequis externes ».

| Composant | Technologie | Dossier |
|---|---|---|
| API | Python 3.13, Django 5.2, Django REST Framework, PostgreSQL, Redis/Celery | `backend/` |
| Web | Next.js, React, TypeScript, Tailwind CSS | `web/` |
| Mobile | Flutter — à venir | – |

## Démarrage rapide (Docker)

```bash
cp .env.example .env
docker compose up --build
docker compose exec api python manage.py seed_demo
```

- Web : http://localhost:3000
- API : http://localhost:8000/api/v1/ — documentation interactive : http://localhost:8000/api/docs/

## Démarrage sans Docker

Prérequis : Python 3.13, Node 22, PostgreSQL 16.

```bash
# Base de données
createuser edulink --pwprompt --createdb   # mot de passe : edulink (développement)
createdb edulink --owner edulink

# API
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
export DJANGO_DEBUG=1
python manage.py migrate
python manage.py seed_demo
python manage.py runserver

# Web (autre terminal)
cd web
cp .env.example .env.local
npm install
npm run dev
```

## Comptes de démonstration (fictifs)

Créés par `seed_demo`, uniquement en mode DEBUG, sous le domaine réservé `demo.edulink.test`.
La connexion se fait par code : en développement, le code s'affiche à l'écran (et dans les journaux de l'API).

| Rôle | Identifiant |
|---|---|
| Parent | `parent@demo.edulink.test` |
| Enseignants | `enseignant1@demo.edulink.test` … `enseignant5@demo.edulink.test` |
| Administration | `admin@demo.edulink.test` |

## Tests et qualité

```bash
cd backend && DJANGO_DEBUG=1 pytest     # tests unitaires et d'intégration de l'API
cd backend && ruff check .
cd web && npm run lint && npm run build
cd web && npm run e2e                    # parcours complet, API démarrée (voir web/README.md)
cd web && npm run e2e:messaging          # messagerie et signalement
```

La CI (`.github/workflows/ci.yml`) exécute lint, vérification des migrations, tests, contrôle de la configuration
de production et build du web.

## Configuration

Toutes les variables sont décrites dans [`.env.example`](.env.example). Points de vigilance :

- `DJANGO_DEBUG=0` exige `DJANGO_SECRET_KEY` et `DJANGO_ALLOWED_HOSTS` ; l'API refuse de démarrer sinon.
- `PAYMENT_PROVIDER=sandbox` est **refusé** hors DEBUG. Sans prestataire configuré, l'initiation d'un paiement répond 503.
- `OTP_DEBUG_RETURN_CODE` est sans effet hors DEBUG.

## Déploiement (staging / production)

1. PostgreSQL et Redis managés, stockage objet privé pour `PRIVATE_MEDIA_ROOT` (justificatifs).
2. Image `backend/Dockerfile` (migrations + gunicorn), un conteneur worker `celery -A config worker`.
3. Image `web/Dockerfile` avec `NEXT_PUBLIC_API_URL` pointant vers l'API publique.
4. Proxy inverse TLS transmettant `X-Forwarded-Proto` ; `CORS_ALLOWED_ORIGINS` = origine du web.
5. `python manage.py seed_demo --reference-only` charge le référentiel sans compte de démonstration.
6. Créer le premier administrateur : `python manage.py createsuperuser`, puis attribuer les rôles depuis `/django-admin/`.

Check-list avant mise en production : [`ARCHITECTURE.md`](ARCHITECTURE.md) § Sécurité et [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md) § 6.

## Administration

- Back-office métier : `/admin` sur le web (KPI, vérification des enseignants, utilisateurs, retraits, audit).
- Administration technique : `/django-admin/` sur l'API (référentiels : pays, communes, niveaux, matières ; rôles).

## Documentation

| Document | Contenu |
|---|---|
| [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md) | Modules, hypothèses, matrice des permissions, parcours, backlog et critères d'acceptation, prérequis |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Architecture, dossiers, modèle de données, décisions, sécurité |
| [`docs/API.md`](docs/API.md) · [`docs/openapi.yaml`](docs/openapi.yaml) | Endpoints |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | Identité visuelle et composants |
| [`ROADMAP.md`](ROADMAP.md) · [`CHANGELOG.md`](CHANGELOG.md) | Évolutions |
