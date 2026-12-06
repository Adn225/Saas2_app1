"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { homePathFor, SPACE_PATH, useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { safeNext } from "@/lib/nav";
import { FormError } from "@/components/ui/Alert";
import { Button, LinkButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/icons";
import { PageLoader } from "@/components/ui/Spinner";

type Choice = "parent" | "teacher";

const CHOICES: { role: Choice; icon: IconName; title: string; text: string }[] = [
  {
    role: "parent",
    icon: "users",
    title: "Je suis parent",
    text: "Je cherche un enseignant pour mon enfant et je souhaite suivre ses progrès.",
  },
  {
    role: "teacher",
    icon: "graduation",
    title: "Je suis enseignant",
    text: "Je propose des cours particuliers et je souhaite recevoir des demandes.",
  },
];

export function RoleSelection() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { user, loading, setUser } = useAuth();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [fullName, setFullName] = useState("");
  const [nameError, setNameError] = useState<string>();
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/connexion?next=/bienvenue");
  }, [loading, user, router]);

  if (loading || !user) return <PageLoader />;

  const available = CHOICES.filter((c) => !user.roles.includes(c.role));
  const firstTime = user.roles.length === 0;
  const needsName = !user.full_name;

  if (available.length === 0) {
    return (
      <div>
        <h1 className="text-2xl font-bold">Vos espaces sont déjà actifs</h1>
        <p className="mt-2 text-muted">Votre compte dispose déjà des espaces parent et enseignant.</p>
        <div className="mt-6">
          <LinkButton href={homePathFor(user)}>Accéder à mon espace</LinkButton>
        </div>
      </div>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!choice) return;
    if (needsName && fullName.trim().length < 2) {
      setNameError("Indiquez votre nom complet.");
      return;
    }
    setNameError(undefined);
    setPending(true);
    setError(undefined);
    try {
      if (needsName) await api.auth.updateMe({ full_name: fullName.trim() });
      const updated = await api.auth.addRole(choice);
      setUser(updated);
      const target = SPACE_PATH[choice];
      // On ne suit la destination demandée que si elle appartient à l'espace choisi ou est publique.
      const other = SPACE_PATH[choice === "parent" ? "teacher" : "parent"];
      router.replace(next && !next.startsWith(other) && !next.startsWith("/admin") ? next : target);
    } catch (e) {
      setError(toApiError(e));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <h1 className="text-2xl font-bold sm:text-3xl">{firstTime ? "Bienvenue sur EduLink" : "Ajouter un espace"}</h1>
      <p className="mt-2 text-muted">
        {firstTime
          ? "Dites-nous comment vous souhaitez utiliser EduLink. Vous pourrez ajouter l'autre espace plus tard."
          : "Un même compte peut réunir un espace parent et un espace enseignant."}
      </p>

      <fieldset className="mt-6">
        <legend className="sr-only">Type de compte</legend>
        <div className="grid gap-3">
          {available.map((c) => (
            <label
              key={c.role}
              className={cn(
                "flex cursor-pointer gap-4 rounded-xl border bg-surface p-4",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                choice === c.role ? "border-primary-text ring-1 ring-primary-text" : "border-line-strong hover:bg-surface-2",
              )}
            >
              <input
                type="radio"
                name="role"
                value={c.role}
                checked={choice === c.role}
                onChange={() => setChoice(c.role)}
                className="sr-only"
              />
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
                <Icon name={c.icon} size={20} />
              </span>
              <span>
                <span className="block font-semibold">{c.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{c.text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {needsName && (
        <Input
          wrapperClassName="mt-5"
          label="Nom complet"
          name="full_name"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={nameError ?? error?.field("full_name")}
          hint="Il sera visible par les enseignants ou les parents avec qui vous échangez."
          required
        />
      )}

      <div className="mt-5">
        <FormError error={error} shownFields={["full_name"]} />
      </div>
      <Button type="submit" size="lg" block className="mt-5" disabled={!choice} loading={pending}>
        Continuer
      </Button>
    </form>
  );
}
