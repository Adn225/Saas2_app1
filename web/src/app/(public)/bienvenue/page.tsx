import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoader } from "@/components/ui/Spinner";
import { RoleSelection } from "./RoleSelection";

export const metadata: Metadata = { title: "Bienvenue" };

export default function WelcomePage() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6 sm:py-16">
      <Suspense fallback={<PageLoader />}>
        <RoleSelection />
      </Suspense>
    </div>
  );
}
