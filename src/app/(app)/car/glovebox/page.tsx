import type { Metadata } from "next";

import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { today } from "@/server/journal-data";
import { listDocuments } from "@/server/ownership";

import { GloveboxView } from "./_view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Glovebox" };

export default async function GloveboxPage() {
  const docs = await listDocuments();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Glovebox"
        info={
          <InfoButton title="Glovebox">
            <p>The car&apos;s papers in one tray: insurance, registration, the loan, the warranty and the purchase papers. Add a photo or a PDF, and a renewal date if it has one. You get a note in Needs attention 30 days and 7 days before it runs out.</p>
            <p>Files stay on this PC, in the Journal&apos;s own storage. Tap a card to open it full screen and bright, to show at a counter. With privacy mode on, the tray stays closed until you open it.</p>
          </InfoButton>
        }
      />
      <GloveboxView docs={docs} today={today()} />
    </div>
  );
}
