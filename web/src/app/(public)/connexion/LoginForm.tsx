"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { homePathFor, useAuth } from "@/lib/auth";
import { safeNext } from "@/lib/nav";
import type { OtpRequestResponse } from "@/lib/types";
import { Alert, FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox, Input } from "@/components/ui/Field";
import { PageLoader } from "@/components/ui/Spinner";

const RESEND_COOLDOWN = 60;

function validateIdentifier(value: string): string | undefined {
  const v = value.trim();
  if (!v) return "Saisissez votre adresse e-mail ou votre numéro de téléphone.";
  if (v.includes("@")) return /^\S+@\S+\.\S+$/.test(v) ? undefined : "Adresse e-mail invalide.";
  return /^\+[1-9]\d{7,14}$/.test(v.replace(/[\s\-.()]/g, ""))
    ? undefined
    : "Numéro au format international attendu, par exemple +2250700000000.";
}

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { user, loading, signIn } = useAuth();

  const [step, setStep] = useState<"identifier" | "code">("identifier");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [termsRequired, setTermsRequired] = useState(false);
  const [otp, setOtp] = useState<OtpRequestResponse | null>(null);
  const [clientError, setClientError] = useState<string>();
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Déjà connecté : on quitte la page de connexion.
  useEffect(() => {
    if (loading || !user) return;
    const noRole = user.roles.length === 0;
    if (noRole) router.replace(next ? `/bienvenue?next=${encodeURIComponent(next)}` : "/bienvenue");
    else router.replace(next ?? homePathFor(user));
  }, [loading, user, next, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const requestCode = async () => {
    const problem = validateIdentifier(identifier);
    setClientError(problem);
    if (problem) return;
    setPending(true);
    setError(undefined);
    try {
      const response = await api.auth.requestOtp(identifier.trim());
      setOtp(response);
      setCode("");
      setStep("code");
      setCooldown(RESEND_COOLDOWN);
    } catch (e) {
      const apiError = toApiError(e);
      setError(apiError);
      // Un code a déjà été envoyé il y a moins d'une minute : on laisse l'utilisateur le saisir.
      if (apiError.status === 429 && step === "identifier" && /patienter/i.test(apiError.message)) setStep("code");
    } finally {
      setPending(false);
    }
  };

  const verify = async () => {
    if (!/^\d{6}$/.test(code)) {
      setClientError("Le code comporte 6 chiffres.");
      return;
    }
    setClientError(undefined);
    setPending(true);
    setError(undefined);
    try {
      signIn(await api.auth.verifyOtp(identifier.trim(), code, acceptTerms));
      // La redirection est faite par l'effet ci-dessus dès que l'utilisateur est en contexte.
    } catch (e) {
      const apiError = toApiError(e);
      if (apiError.code === "terms_required") {
        // Le backend consomme le code avant de vérifier les conditions : un nouveau code est nécessaire.
        setTermsRequired(true);
        setCode("");
      }
      setError(apiError);
      setPending(false);
    }
  };

  if (loading || user) return <PageLoader />;

  return (
    <Card>
      <h1 className="text-2xl font-bold">{step === "identifier" ? "Connexion ou inscription" : "Saisissez votre code"}</h1>
      <p className="mt-2 text-muted">
        {step === "identifier"
          ? "Pas de mot de passe à retenir : nous vous envoyons un code à usage unique."
          : `Un code à 6 chiffres a été envoyé à ${identifier.trim()}. Il est valable 10 minutes.`}
      </p>

      {step === "identifier" ? (
        <form
          className="mt-6 space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            requestCode();
          }}
        >
          <Input
            label="E-mail ou numéro de téléphone"
            name="identifier"
            autoComplete="username"
            inputMode="email"
            placeholder="vous@exemple.ci ou +2250700000000"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            error={clientError ?? error?.field("identifier")}
            required
          />
          <FormError error={error} shownFields={["identifier"]} />
          <Button type="submit" block loading={pending}>
            Recevoir mon code
          </Button>
        </form>
      ) : (
        <form
          className="mt-6 space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            verify();
          }}
        >
          {otp?.debug_code && (
            <Alert tone="warning" title="Mode développement">
              Aucun message n&apos;est réellement envoyé. Code à saisir :{" "}
              <strong data-testid="debug-code" className="font-mono text-base tracking-widest">
                {otp.debug_code}
              </strong>
            </Alert>
          )}
          <Input
            label="Code de vérification"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            className="font-mono text-lg tracking-[0.4em]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            error={clientError ?? error?.field("code")}
            required
          />
          <Checkbox
            name="accept_terms"
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            label="Première connexion ? En créant mon compte, j'accepte les conditions d'utilisation et la politique de confidentialité d'EduLink."
            error={termsRequired && !acceptTerms ? "Cochez cette case pour créer votre compte." : undefined}
          />
          {termsRequired ? (
            <Alert tone="danger" title="Acceptation des conditions requise">
              Aucun compte n&apos;existe encore pour cet identifiant. Cochez la case ci-dessus, puis demandez un
              nouveau code{cooldown > 0 ? ` (disponible dans ${cooldown} s)` : ""}.
            </Alert>
          ) : (
            <FormError error={error} shownFields={["code"]} />
          )}
          <Button type="submit" block loading={pending} disabled={termsRequired && code.length < 6}>
            Valider et continuer
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <button
              type="button"
              className="font-medium text-primary-text underline-offset-4 hover:underline"
              onClick={() => {
                setStep("identifier");
                setError(undefined);
                setClientError(undefined);
                setTermsRequired(false);
              }}
            >
              Modifier l&apos;identifiant
            </button>
            <button
              type="button"
              disabled={cooldown > 0 || pending}
              className="font-medium text-primary-text underline-offset-4 hover:underline disabled:text-muted disabled:no-underline"
              onClick={() => {
                setTermsRequired(false);
                requestCode();
              }}
            >
              {cooldown > 0 ? `Renvoyer le code (${cooldown} s)` : "Renvoyer le code"}
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}
