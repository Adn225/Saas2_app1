# Endpoints de l'API REST (v1)

Généré depuis `docs/openapi.yaml` (source de vérité ; Swagger interactif sur `/api/docs/`).
Régénérer : `python manage.py spectacular --file ../docs/openapi.yaml && python scripts/gen_api_md.py`.

« JWT » = en-tête `Authorization: Bearer <access>`. Les contrôles de rôle et de propriété sont décrits dans `docs/SPECIFICATION.md` §3.

| Méthode | Chemin | Accès | Description |
|---|---|---|---|
| POST | `/api/v1/auth/logout/` | JWT |  |
| GET | `/api/v1/auth/me/` | JWT |  |
| PUT | `/api/v1/auth/me/` | JWT |  |
| PATCH | `/api/v1/auth/me/` | JWT |  |
| POST | `/api/v1/auth/me/deactivate/` | JWT |  |
| POST | `/api/v1/auth/me/roles/` | JWT | Un même compte peut cumuler les espaces parent et enseignant. |
| POST | `/api/v1/auth/otp/request/` | Public | Étape 1 : envoie un code à usage unique (connexion et inscription confondues). |
| POST | `/api/v1/auth/otp/verify/` | Public | Étape 2 : vérifie le code, crée le compte au besoin et délivre les jetons JWT. |
| POST | `/api/v1/auth/token/refresh/` | JWT | Takes a refresh type JSON web token and returns an access type JSON web |
| GET | `/api/v1/backoffice/audit-logs/` | JWT |  |
| GET | `/api/v1/backoffice/kpis/` | JWT |  |
| GET | `/api/v1/backoffice/payouts/` | JWT |  |
| POST | `/api/v1/backoffice/payouts/{id}/decision/` | JWT | Enregistre le résultat d'un reversement effectué via le prestataire habilité. |
| GET | `/api/v1/backoffice/safety-reports/` | JWT | Les agents ne lisent une conversation privée que si elle a été signalée. |
| POST | `/api/v1/backoffice/safety-reports/{id}/decision/` | JWT |  |
| GET | `/api/v1/backoffice/users/` | JWT |  |
| POST | `/api/v1/backoffice/users/{id}/status/` | JWT |  |
| GET | `/api/v1/backoffice/verifications/` | JWT |  |
| POST | `/api/v1/backoffice/verifications/{id}/decision/` | JWT | Le badge « vérifié » n'est attribué que par cette action humaine, journalisée. |
| GET | `/api/v1/bookings/` | JWT | Un utilisateur ne voit que les réservations où il est parent ou enseignant. |
| POST | `/api/v1/bookings/` | JWT | Un utilisateur ne voit que les réservations où il est parent ou enseignant. |
| GET | `/api/v1/bookings/{id}/` | JWT | Un utilisateur ne voit que les réservations où il est parent ou enseignant. |
| POST | `/api/v1/bookings/{id}/accept/` | JWT | Un utilisateur ne voit que les réservations où il est parent ou enseignant. |
| POST | `/api/v1/bookings/{id}/cancel/` | JWT | Un utilisateur ne voit que les réservations où il est parent ou enseignant. |
| POST | `/api/v1/bookings/{id}/decline/` | JWT | Un utilisateur ne voit que les réservations où il est parent ou enseignant. |
| POST | `/api/v1/bookings/{id}/review/` | JWT | Un utilisateur ne voit que les réservations où il est parent ou enseignant. |
| GET | `/api/v1/conversations/` | JWT | Messagerie parent ↔ enseignant. Seuls les deux participants accèdent au fil (404 pour tout autre). |
| POST | `/api/v1/conversations/` | JWT | Ouvre (ou retrouve) le fil avec un enseignant. Réservé aux parents. |
| GET | `/api/v1/conversations/{id}/` | JWT | Messagerie parent ↔ enseignant. Seuls les deux participants accèdent au fil (404 pour tout autre). |
| GET | `/api/v1/conversations/{id}/messages/` | JWT | Messagerie parent ↔ enseignant. Seuls les deux participants accèdent au fil (404 pour tout autre). |
| POST | `/api/v1/conversations/{id}/messages/` | JWT | Messagerie parent ↔ enseignant. Seuls les deux participants accèdent au fil (404 pour tout autre). |
| POST | `/api/v1/conversations/{id}/read/` | JWT | Messagerie parent ↔ enseignant. Seuls les deux participants accèdent au fil (404 pour tout autre). |
| POST | `/api/v1/conversations/{id}/report/` | JWT | Messagerie parent ↔ enseignant. Seuls les deux participants accèdent au fil (404 pour tout autre). |
| GET | `/api/v1/education/levels/` | Public |  |
| GET | `/api/v1/education/subjects/` | Public |  |
| GET | `/api/v1/geo/cities/` | Public |  |
| GET | `/api/v1/geo/communes/` | Public |  |
| GET | `/api/v1/geo/countries/` | Public |  |
| GET | `/api/v1/notifications/` | JWT |  |
| POST | `/api/v1/notifications/{id}/read/` | JWT |  |
| GET | `/api/v1/parent/children/` | JWT |  |
| POST | `/api/v1/parent/children/` | JWT |  |
| GET | `/api/v1/parent/children/{id}/` | JWT |  |
| PUT | `/api/v1/parent/children/{id}/` | JWT |  |
| PATCH | `/api/v1/parent/children/{id}/` | JWT |  |
| DELETE | `/api/v1/parent/children/{id}/` | JWT |  |
| GET | `/api/v1/parent/profile/` | JWT |  |
| PUT | `/api/v1/parent/profile/` | JWT |  |
| PATCH | `/api/v1/parent/profile/` | JWT |  |
| GET | `/api/v1/payments/` | JWT |  |
| POST | `/api/v1/payments/` | JWT |  |
| GET | `/api/v1/payments/{id}/` | JWT |  |
| POST | `/api/v1/payments/{id}/sandbox-complete/` | JWT | DÉVELOPPEMENT UNIQUEMENT : simule la notification signée du prestataire sandbox. |
| POST | `/api/v1/payments/webhooks/{provider}/` | Public | Notification serveur-à-serveur du prestataire. Authentifiée par signature, jamais par session. |
| GET | `/api/v1/sessions/` | JWT |  |
| GET | `/api/v1/sessions/{id}/` | JWT |  |
| POST | `/api/v1/sessions/{id}/end/` | JWT |  |
| POST | `/api/v1/sessions/{id}/report/` | JWT |  |
| POST | `/api/v1/sessions/{id}/start/` | JWT |  |
| GET | `/api/v1/teacher/availabilities/` | JWT |  |
| POST | `/api/v1/teacher/availabilities/` | JWT |  |
| GET | `/api/v1/teacher/availabilities/{id}/` | JWT |  |
| PUT | `/api/v1/teacher/availabilities/{id}/` | JWT |  |
| PATCH | `/api/v1/teacher/availabilities/{id}/` | JWT |  |
| DELETE | `/api/v1/teacher/availabilities/{id}/` | JWT |  |
| GET | `/api/v1/teacher/earnings/` | JWT |  |
| GET | `/api/v1/teacher/payouts/` | JWT |  |
| POST | `/api/v1/teacher/payouts/` | JWT |  |
| GET | `/api/v1/teacher/profile/` | JWT |  |
| PUT | `/api/v1/teacher/profile/` | JWT |  |
| PATCH | `/api/v1/teacher/profile/` | JWT |  |
| POST | `/api/v1/teacher/profile/submit-verification/` | JWT | Soumet le dossier : exige une pièce d'identité et au moins un diplôme. |
| GET | `/api/v1/teacher/qualifications/` | JWT |  |
| POST | `/api/v1/teacher/qualifications/` | JWT |  |
| GET | `/api/v1/teacher/qualifications/{id}/` | JWT |  |
| PUT | `/api/v1/teacher/qualifications/{id}/` | JWT |  |
| PATCH | `/api/v1/teacher/qualifications/{id}/` | JWT |  |
| DELETE | `/api/v1/teacher/qualifications/{id}/` | JWT |  |
| GET | `/api/v1/teacher/verification-documents/` | JWT |  |
| POST | `/api/v1/teacher/verification-documents/` | JWT |  |
| GET | `/api/v1/teachers/` | Public | Recherche publique : profils publiés uniquement, vérifiés en premier. |
| GET | `/api/v1/teachers/{id}/` | Public |  |
| GET | `/api/v1/teachers/{id}/reviews/` | Public |  |
| GET | `/api/v1/verification-documents/{id}/download/` | JWT | Téléchargement d'un justificatif : réservé à son propriétaire et aux agents de vérification. |
