# EduLink Africa — Cahier des charges fonctionnel (synthèse opérationnelle)

Ce document traduit le cahier des charges de référence en périmètre livrable. Il indique pour chaque
élément son **état réel** : ✅ livré et testé, 🟡 partiel, ⏳ planifié (voir `ROADMAP.md`).

## 1. Modules fonctionnels

| # | Module | Contenu | Phase | État |
|---|---|---|---|---|
| M1 | Comptes & authentification | Inscription/connexion par OTP (e-mail ou téléphone), JWT avec rotation, multi-rôles, consentements, désactivation | 1 | ✅ |
| M1b | Authentification avancée | Google / Apple, 2FA, liste des appareils, récupération de compte assistée | 1+ | ⏳ |
| M2 | Référentiel géographique | Pays, villes, communes (centres de zone) | 1 | ✅ |
| M3 | Référentiel éducatif | Systèmes éducatifs, cycles, niveaux, examens, matières | 1 | ✅ |
| M4 | Espace parent | Profil, enfants (consentement parental), réservations, paiements, évaluations | 1 | ✅ |
| M5 | Espace enseignant | CV numérique, diplômes, disponibilités, justificatifs, demandes, séances, rapports, gains, retraits | 1 | ✅ |
| M6 | Vérification des enseignants | Dépôt privé des pièces, file d'attente, décision humaine journalisée, badge | 1 | ✅ |
| M7 | Recherche & filtrage | Matière, niveau, commune, distance, tarif, expérience, note, mode, langue, jour, statut vérifié | 1 | ✅ (liste) / ⏳ carte |
| M8 | Réservation | Essai, ponctuel, plusieurs séances ; acceptation/refus ; annulation ; anti-chevauchement | 1 | ✅ |
| M8b | Abonnement mensuel, devis, remplaçant | | 1+ | ⏳ |
| M9 | Paiement | Abstraction fournisseur, idempotence, webhooks signés, commission, reçu, remboursement, retraits | 1 | 🟡 sandbox uniquement — agrégateur réel à contractualiser |
| M10 | Séances & qualité | Démarrage/fin horodatés, code de confirmation parental, rapport, évaluation multicritère | 1 | ✅ |
| M11 | Notifications | Notifications in-app sur chaque événement | 1 | ✅ in-app / ⏳ push, SMS, e-mail transactionnel |
| M12 | Back-office | KPI, vérifications, utilisateurs (suspension), retraits, journal d'audit | 1 | ✅ |
| M13 | Messagerie sécurisée | Fil parent ↔ enseignant, non-lus, blocage des coordonnées avant paiement, signalement confidentiel, file de modération | 1 | ✅ texte / ⏳ pièces jointes, temps réel |
| M14 | Ressources pédagogiques, QCM, progression, abonnements Premium | | 2 | ⏳ |
| M15 | Établissements (multi-tenant) | | 3 | ⏳ |
| M16 | IA pédagogique (RAG, assistant, matching explicable) | | 4 | ⏳ |
| M17 | Application mobile Flutter | | 1+ | ⏳ (voir §7) |

## 2. Hypothèses retenues (à valider)

1. **Montants entiers en XOF** (pas de décimales) ; la devise est portée par chaque transaction pour l'expansion.
2. **Connexion sans mot de passe (OTP)** pour tous les utilisateurs : adaptée aux usages mobiles, supprime le risque de mots de passe faibles.
3. **Commission de 12 %** par défaut (`PLATFORM_COMMISSION_RATE`), figée sur chaque réservation au moment de la demande.
4. **Annulation gratuite par le parent jusqu'à 24 h** avant la première séance d'une réservation payée ; au-delà, passage par l'assistance. Toute annulation d'une réservation payée crée une demande de remboursement traitée par les opérations.
5. **Créneau réservable** : début ≥ 2 h dans le futur, durée de 30 min à 4 h, 20 séances maximum par réservation.
6. **L'élève n'a pas de compte propre en phase 1** : il est géré par son parent (minimisation des données de mineurs). Le compte élève arrive avec la phase 2.
7. **Géolocalisation par commune** : on ne stocke aucune coordonnée de domicile. La distance est calculée entre centres de communes. PostGIS sera introduit quand la recherche à l'adresse sera nécessaire (image Docker déjà compatible).
8. **Les fonds ne sont jamais détenus par EduLink** : encaissement et reversements passeront par un prestataire agréé. L'application enregistre les écritures ; un agent constate le versement.
9. Les coordonnées des communes du jeu de démonstration sont approximatives et à vérifier avant production.
10. **Messagerie** : seul le parent ouvre un fil (jamais l'élève, jamais l'enseignant en premier) ; un fil par binôme
    parent-enseignant ; numéros de téléphone et e-mails refusés tant qu'aucune réservation payée n'existe entre eux
    (protection contre le contournement de la plateforme et le démarchage) ; actualisation par interrogation périodique
    plutôt que WebSocket ; les agents ne lisent un fil que s'il a été signalé.

## 3. Matrice des rôles et permissions

Rôles : **P** parent, **E** enseignant, **O** agent opérationnel, **S** super-administrateur. (Élève et établissement : phases 2-3.)
« propre » = uniquement les objets appartenant à l'utilisateur ; tout autre objet répond **404** (pas de fuite d'existence).

| Ressource / action | Public | P | E | O | S |
|---|---|---|---|---|---|
| Rechercher / consulter un profil enseignant publié | ✔ | ✔ | ✔ | ✔ | ✔ |
| Coordonnées (e-mail, téléphone) d'un enseignant | ✗ | ✗ | propre | ✔ | ✔ |
| S'attribuer le rôle parent ou enseignant | – | ✔ | ✔ | ✔ | ✔ |
| S'attribuer un rôle d'administration | ✗ | ✗ | ✗ | ✗ | via Django admin |
| Enfants : créer / lire / modifier / supprimer | ✗ | propre | ✗ | ✗ | ✗ |
| Profil enseignant, diplômes, disponibilités | ✗ | ✗ | propre | ✗ | ✗ |
| Déposer / télécharger un justificatif | ✗ | ✗ | propre | lecture (journalisée) | lecture (journalisée) |
| Attribuer ou retirer le badge « vérifié » | ✗ | ✗ | ✗ | ✔ | ✔ |
| Créer une réservation | ✗ | ✔ (ses enfants) | ✗ | ✗ | ✗ |
| Lire une réservation / séance | ✗ | propre | propre | ✗ (API) | ✗ (API) |
| Accepter / refuser une demande | ✗ | ✗ | propre | ✗ | ✗ |
| Annuler | ✗ | propre | propre | ✗ | ✗ |
| Adresse du domicile | ✗ | propre | après paiement | ✗ | ✗ |
| Code de confirmation de séance | ✗ | propre, après paiement | ✗ | ✗ | ✗ |
| Démarrer / terminer une séance, rédiger le rapport | ✗ | ✗ | propre | ✗ | ✗ |
| Payer | ✗ | propre | ✗ | ✗ | ✗ |
| Évaluer l'enseignant | ✗ | propre, réservation terminée | ✗ | ✗ | ✗ |
| Gains, demande de retrait | ✗ | ✗ | propre | ✗ | ✗ |
| Ouvrir une conversation avec un enseignant publié | ✗ | ✔ | ✗ | ✗ | ✗ |
| Lire / écrire dans une conversation | ✗ | propre | propre (après le 1er message du parent) | ✗ | ✗ |
| Signaler une conversation | ✗ | propre | propre | ✗ | ✗ |
| Lire une conversation signalée, traiter le signalement | ✗ | ✗ | ✗ | ✔ | ✔ |
| KPI, utilisateurs, file des retraits | ✗ | ✗ | ✗ | ✔ | ✔ |
| Suspendre un administrateur | ✗ | ✗ | ✗ | ✗ | ✔ |
| Journal d'audit | ✗ | ✗ | ✗ | ✗ | ✔ |

## 4. Parcours utilisateurs

**Parent** : connexion OTP → choix du rôle → ajout d'un enfant (consentement) → recherche filtrée → profil enseignant
→ demande de cours (créneaux, mode) → *l'enseignant accepte* → paiement → réservation confirmée, code de séance visible
→ le jour J, communique le code en fin de cours → lit le rapport → évalue l'enseignant.

**Enseignant** : connexion OTP → rôle enseignant → complète son profil (publication automatique quand il est complet)
→ dépose pièce d'identité + diplôme → soumet le dossier → *un agent valide* → badge vérifié → reçoit une demande
→ accepte → après paiement, voit l'adresse → démarre la séance → la termine avec le code du parent → rédige le rapport
→ suit ses gains → demande un retrait Mobile Money.

**Agent opérationnel** : consulte les KPI → file de vérification → ouvre les justificatifs → approuve ou refuse (motif obligatoire)
→ traite les retraits → suspend un compte en cas d'incident.

États d'une réservation : `pending → accepted → confirmed → completed`, sorties `declined` et `cancelled`.

## 5. Backlog priorisé du MVP et critères d'acceptation

Chaque critère ✅ est couvert par un test automatisé (`backend/apps/*/tests`).

| Prio | Fonctionnalité | Critères d'acceptation | État |
|---|---|---|---|
| P0 | Connexion OTP | Code à 6 chiffres haché, expiré après 10 min, 5 essais max, renvoi limité (60 s), débit limité par IP ; création de compte seulement avec acceptation des conditions ; compte suspendu refusé, y compris avec un jeton encore valide | ✅ |
| P0 | Multi-rôles | Seuls « parent » et « enseignant » sont auto-attribuables ; l'e-mail, le téléphone et le statut ne sont pas modifiables par l'utilisateur | ✅ |
| P0 | Enfants | Création refusée sans consentement parental ; consentement tracé ; un parent ne voit que ses enfants | ✅ |
| P0 | Profil enseignant | Publié uniquement s'il est complet ; tarif borné ; le badge ne peut pas être auto-attribué | ✅ |
| P0 | Vérification | Soumission impossible sans pièce d'identité et diplôme ; formats PDF/JPG/PNG ≤ 5 Mo ; aucun lien public vers les pièces ; décision réservée aux agents, motif obligatoire en cas de refus, action journalisée | ✅ |
| P0 | Recherche | Filtres combinables ; profils non publiés ou suspendus invisibles ; vérifiés en premier ; tri par distance ; aucune coordonnée personnelle exposée | ✅ |
| P0 | Réservation | Matière et mode proposés par l'enseignant ; enfant du parent ; pas de chevauchement ; prix = tarif × durée, figé ; un enseignant ne peut pas accepter deux cours simultanés | ✅ |
| P0 | Cloisonnement | Un tiers (autre parent, autre enseignant) reçoit 404 sur toute réservation ou séance | ✅ |
| P0 | Paiement | Impossible avant acceptation ; en-tête d'idempotence obligatoire et rejouable ; webhook refusé si signature invalide ; événement dupliqué ignoré ; montant falsifié refusé ; un seul paiement réussi par réservation (contrainte en base) ; second encaissement → remboursement | ✅ (sandbox) |
| P0 | Séance | Démarrage seulement si payée et à l'heure (−30 min) ; fin validée par le code du parent, 5 essais max ; rapport unique après la fin | ✅ |
| P1 | Évaluation | Un avis par réservation terminée, par le parent ; moyenne de l'enseignant recalculée | ✅ |
| P1 | Annulation / remboursement | Règle des 24 h ; séances annulées ; demande de remboursement créée | ✅ |
| P1 | Gains & retraits | Net = séances réalisées et payées − commission ; retrait ≤ solde, minimum 1 000 XOF | ✅ |
| P1 | Back-office | Fermé aux rôles non administrateurs ; un agent ne peut suspendre ni lui-même ni un administrateur | ✅ |
| P1 | Messagerie | Un seul fil par binôme ; l'enseignant ne peut pas écrire le premier ; tiers et agents → 404 ; coordonnées refusées avant réservation payée, acceptées après ; une notification par salve de non-lus ; signalement invisible pour l'autre partie ; traitement réservé aux agents, note obligatoire | ✅ |
| P1 | Agrégateur de paiement réel | Transactions Wave / Orange / MTN / Moov / carte de bout en bout en environnement de test du prestataire | ⏳ |
| P1 | SMS OTP réel | Passerelle SMS branchée sur `SMS_BACKEND` | ⏳ |
| P2 | Carte, abonnement mensuel, devis, remplaçant, Google/Apple, 2FA | | ⏳ |

## 6. Prérequis externes (bloquants pour la production)

| Besoin | Ce qu'il faut fournir |
|---|---|
| Paiement | Contrat et clés API d'un agrégateur agréé couvrant Wave, Orange Money, MTN MoMo, Moov Money et cartes ; URL de webhook ; règles de reversement |
| SMS | Compte auprès d'une passerelle SMS desservant la Côte d'Ivoire (expéditeur enregistré) |
| E-mail | Service SMTP transactionnel et domaine d'envoi |
| Hébergement | PostgreSQL managé, Redis, stockage objet S3, nom de domaine, certificats |
| Juridique | Déclaration/autorisation auprès de l'autorité ivoirienne de protection des données (ARTCI), CGU, politique de confidentialité, charte enseignant, conditions de remboursement |
| Stores | Comptes Apple Developer et Google Play (application mobile) |

## 7. Application mobile

L'application Flutter n'est **pas commencée** : la chaîne d'outils Flutter n'était pas disponible dans l'environnement de
développement de cette itération, et livrer du code Dart jamais compilé aurait été trompeur. L'API est conçue pour elle
(JWT, pagination, réponses compactes). L'interface web est conçue mobile d'abord et utilisable sur un smartphone Android
d'entrée de gamme en attendant.
