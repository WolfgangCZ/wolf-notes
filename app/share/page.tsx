"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

// The token lives in the URL hash (never sent to the server), so the page renders only in the browser.
const SharedSheet = dynamic(() => import("@/components/characters/SharedSheet"), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center text-muted">
      <Loader2 className="animate-spin" />
    </div>
  ),
});

export default function SharePage() {
  return <SharedSheet />;
}
