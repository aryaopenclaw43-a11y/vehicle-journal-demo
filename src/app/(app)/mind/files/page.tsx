import Link from "next/link";
import { Card } from "@/components/kit";
import { attachments } from "@/server/vault/attachments";
import { getNote, mindHref, noteIds } from "@/server/vault/files";
import { AddFile } from "../forms";

export const dynamic = "force-dynamic";
export default async function Files() {
  const [ids, files] = await Promise.all([noteIds(), attachments()]);
  const targets = ids
    .filter((id) => /^(Days|Drives|Charges|Places|Money)\//.test(id))
    .map((id) => ({ id, title: id.replace(/^(\w+)\/(?:\d{4}\/)?/, "$1 · ") }));
  return (
    <div className="grid gap-4">
      <div>
        <Link className="inline-flex min-h-11 items-center text-champagne" href="/mind">
          Back to Digital mind
        </Link>
        <h1 className="t-large-title">Files</h1>
      </div>
      <Card title="Add a file">
        <AddFile targets={targets} />
      </Card>
      <Card title="Saved files">
        {files.length ? (
          <ul>
            {[...files].reverse().map((f) => (
              <li key={f.id}>
                <Link href={mindHref(f.note)} className="inline-flex min-h-11 items-center text-champagne">
                  {f.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>No files added yet.</p>
        )}
      </Card>
    </div>
  );
}
