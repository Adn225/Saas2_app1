"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useApi, useReference } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { ParentProfile } from "@/lib/types";
import { Alert, ErrorState, FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, PageHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { PageLoader } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

function ProfileForm({ profile }: { profile: ParentProfile }) {
  const toast = useToast();
  const { user, setUser } = useAuth();
  const { communes } = useReference();
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [commune, setCommune] = useState(profile.commune ? String(profile.commune) : "");
  const [address, setAddress] = useState(profile.address);
  const [nameError, setNameError] = useState<string>();
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (fullName.trim().length < 2) {
      setNameError("Indiquez votre nom complet.");
      return;
    }
    setNameError(undefined);
    setPending(true);
    setError(undefined);
    try {
      if (fullName.trim() !== user?.full_name) setUser(await api.auth.updateMe({ full_name: fullName.trim() }));
      await api.parent.updateProfile({ commune: commune ? Number(commune) : null, address: address.trim() });
      toast.success(t.states.saved);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <Card>
      <form onSubmit={submit} noValidate className="max-w-xl space-y-4">
        <Input label="Nom complet" name="full_name" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={nameError ?? error?.field("full_name")} required maxLength={120} />
        <Input label="Identifiant de connexion" value={user?.email || user?.phone || ""} readOnly disabled hint="L'identifiant ne peut pas être modifié." />
        <Select label="Commune" name="commune" value={commune} onChange={(e) => setCommune(e.target.value)} error={error?.field("commune")}>
          <option value="">Non précisée</option>
          {communes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} — {c.city_name}
            </option>
          ))}
        </Select>
        <Input
          label="Adresse du domicile"
          name="address"
          autoComplete="street-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          error={error?.field("address")}
          maxLength={255}
          placeholder="Quartier, rue, repère…"
        />
        <Alert tone="info" title="Votre adresse reste privée">
          Elle n&apos;est communiquée à l&apos;enseignant qu&apos;une fois la réservation payée, et uniquement pour les
          cours à domicile.
        </Alert>
        <FormError error={error} shownFields={["full_name", "commune", "address"]} />
        <Button type="submit" loading={pending}>
          {t.actions.save}
        </Button>
      </form>
    </Card>
  );
}

export default function ParentProfilePage() {
  const { data, error, loading, reload } = useApi(() => api.parent.profile(), []);
  return (
    <>
      <PageHeader title="Mon profil" description="Vos coordonnées servent à organiser les cours à domicile." />
      {loading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && <ProfileForm profile={data} />}
    </>
  );
}
