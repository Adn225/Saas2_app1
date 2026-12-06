import { HeroSearch } from "@/components/teachers/HeroSearch";
import { LinkButton } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/icons";

const GUARANTEES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "shield",
    title: "Identité et diplômes contrôlés",
    text: "Chaque dossier est examiné par notre équipe avant l'attribution du badge « Vérifié ».",
  },
  {
    icon: "wallet",
    title: "Paiement sécurisé",
    text: "Vous réglez par Mobile Money ou carte, uniquement après l'acceptation de l'enseignant.",
  },
  {
    icon: "file",
    title: "Un rapport après chaque séance",
    text: "Chapitres vus, devoirs, implication de l'élève : vous suivez les progrès sans effort.",
  },
];

const STEPS = [
  {
    title: "Choisissez un enseignant",
    text: "Filtrez par matière, niveau, commune et tarif. Consultez les diplômes et les avis des autres parents.",
  },
  {
    title: "Réservez un créneau",
    text: "Cours d'essai, séance ponctuelle ou plusieurs séances, à domicile ou en ligne. L'enseignant confirme sa disponibilité.",
  },
  {
    title: "Suivez les progrès",
    text: "Vous validez chaque séance avec un code personnel, puis vous recevez le rapport pédagogique.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 sm:pb-20 sm:pt-16">
          <p className="font-display text-sm font-semibold text-accent-text">Soutien scolaire en Côte d&apos;Ivoire</p>
          <h1 className="mt-3 max-w-3xl text-[32px] font-bold leading-[1.12] sm:text-5xl">
            Un enseignant vérifié pour accompagner votre enfant.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">
            EduLink met les familles en relation avec des enseignants et répétiteurs dont l&apos;identité et les
            diplômes ont été contrôlés. Du CP1 à la Terminale, à domicile ou en ligne.
          </p>
          <div className="mt-8 max-w-3xl">
            <HeroSearch />
          </div>
        </div>
      </section>

      <section aria-labelledby="garanties" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <h2 id="garanties" className="sr-only">
          Nos garanties
        </h2>
        <ul className="grid gap-8 md:grid-cols-3 md:gap-10">
          {GUARANTEES.map((item) => (
            <li key={item.title} className="flex gap-4 md:block">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
                <Icon name={item.icon} size={20} />
              </span>
              <div className="md:mt-4">
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-1 text-muted">{item.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="fonctionnement" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <h2 id="fonctionnement" className="text-2xl font-bold sm:text-3xl">
            Comment ça marche
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map((step, index) => (
              <li key={step.title} className="border-t-2 border-primary pt-4">
                <p className="font-display text-sm font-semibold text-primary-text">Étape {index + 1}</p>
                <h3 className="mt-1 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10">
            <LinkButton href="/enseignants" size="lg">
              Voir les enseignants
              <Icon name="arrowRight" />
            </LinkButton>
          </div>
        </div>
      </section>

      <section aria-labelledby="enseignants" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-6 md:grid-cols-[1.4fr_1fr] md:items-center md:gap-12">
          <div>
            <h2 id="enseignants" className="text-2xl font-bold sm:text-3xl">
              Vous êtes enseignant ou répétiteur ?
            </h2>
            <p className="mt-3 max-w-xl text-muted">
              Créez votre profil, indiquez vos matières et vos disponibilités, puis recevez des demandes de familles
              près de chez vous. Vos revenus sont versés sur votre compte Mobile Money.
            </p>
            <ul className="mt-5 space-y-2">
              {["Inscription gratuite", "Vous fixez votre tarif horaire", "Retraits Wave, Orange Money, MTN ou Moov"].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <span className="text-accent-text">
                    <Icon name="check" />
                  </span>
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div className="md:justify-self-end">
            <LinkButton href="/connexion?next=/enseignant" variant="secondary" size="lg">
              Proposer mes cours
            </LinkButton>
          </div>
        </div>
      </section>
    </>
  );
}
