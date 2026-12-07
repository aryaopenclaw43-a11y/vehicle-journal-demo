"use client";

import { ErrorCard } from "@/components/kit/states";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="pt-8">
      <ErrorCard pulledOver title="Pulled over" onRetry={reset}>
        This page could not load. Check that the database container is running, then try again.
      </ErrorCard>
    </div>
  );
}
