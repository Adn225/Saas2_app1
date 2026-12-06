# Design system — EduLink Africa (web)

Intention : inspirer confiance aux parents et aux établissements — sobre, lisible, léger en données. Pas de violet,
pas de dégradés décoratifs, pas d'effets de verre ; des bordures fines plutôt que des ombres.

## Jetons (source : `web/src/app/globals.css`)

| Rôle | Clair | Sombre |
|---|---|---|
| Fond / surface | `#f7f6f3` / `#ffffff` | `#0e1318` / `#151b22` |
| Bordure | `#e3e0d9` | `#29313b` |
| Texte / secondaire | `#1f1d1a` / `#5e5a53` | `#ece9e4` / `#a9a49b` |
| Primaire (bleu profond) | `#0b3b6f` | `#2a66ab` |
| Accent (vert doux : succès, « vérifié ») | `#2e9e6b` | `#45b983` |
| Danger | `#b3261e` | `#c4372e` |
| Anneau de focus | `#2b6cb8` | `#7fb2ea` |

Le thème suit `prefers-color-scheme` et peut être forcé par l'utilisateur (`data-theme`). Les composants n'utilisent que
les variables CSS, jamais de couleur en dur.

- **Typographie** : une police de titres et une police de texte chargées via `next/font` (auto-hébergées, sans requête tierce).
- **Espacement** : grille 4/8 px. **Rayons** : 8 à 12 px. **Icônes** : jeu SVG unique (`components/ui/icons.tsx`), pas d'emoji.
- **Vert** réservé aux états positifs ; le bleu porte les actions.

## Composants (`web/src/components`)

`ui/` : Button, Field (champs et listes avec libellé et erreur), Card, Badge, Alert, Modal, Toast, EmptyState, Spinner,
Pagination, Rating, Avatar, DocumentLink (ouverture authentifiée d'un justificatif).
`layout/` : SiteHeader, SpaceShell (navigation d'espace, barre d'onglets basse sur mobile), NotificationsMenu, ThemeToggle.
`bookings/` : BookingRow, BookingTimeline, PaymentPanel, ReportView, ReviewForm, ChildForm.

## Règles d'interface

- Mobile d'abord : tout écran est utilisable à 360 px de large.
- Chaque vue de données gère chargement, erreur (avec « Réessayer ») et état vide.
- Formulaires : validation côté client, erreurs serveur affichées par champ, bouton désactivé pendant l'envoi.
- Accessibilité : HTML sémantique, libellé sur chaque champ, focus visible, erreurs annoncées (`aria-live`), contraste AA visé.
- Tout élément de démonstration est étiqueté (code OTP « mode développement », « Paiement de démonstration (sandbox) »).
- Montants : `5 000 FCFA`. Dates en français, fuseau Africa/Abidjan.

Captures : `docs/screenshots/`.
