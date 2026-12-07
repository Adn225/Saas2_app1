import { Suspense } from "react";
import { MessagesView } from "@/components/messaging/MessagesView";
import { PageLoader } from "@/components/ui/Spinner";

export default function MessagesPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <MessagesView />
    </Suspense>
  );
}
