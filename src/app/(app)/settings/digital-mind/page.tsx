import Link from "next/link";
import { Card } from "@/components/kit";
import { vaultStatus } from "@/server/vault/export";
import { TZ } from "@/server/journal-data";
import { RebuildVault } from "../../mind/forms";

export const dynamic = "force-dynamic";
export default async function SettingsMind() {
  const status = await vaultStatus();
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Digital mind settings</h1>
      <Card title="Local vault">
        <p>
          <code>demo/vault</code>
        </p>
        <p className="my-3">
          {status
            ? `${status.count} generated notes · Last export ${new Date(status.at).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: TZ })}`
            : "Waiting for the first export."}
        </p>
        <RebuildVault />
        <Link href="/mind" className="inline-flex min-h-11 items-center text-champagne">
          Open Digital mind
        </Link>
      </Card>
    </div>
  );
}
