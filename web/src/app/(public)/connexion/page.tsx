import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoader } from "@/components/ui/Spinner";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:px-6 sm:py-16">
      <Suspense fallback={<PageLoader />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
