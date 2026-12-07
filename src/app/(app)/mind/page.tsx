import Link from "next/link";
import { Card } from "@/components/kit";
import { MatchPhoto } from "@/components/views/match-photo";
import { getNote, mindHref, validId } from "@/server/vault/files";
import { vaultStatus } from "@/server/vault/export";
import { backlinks, searchVault } from "@/server/vault/search";
import { OwnerNotes, RebuildVault } from "./forms";

export const dynamic = "force-dynamic";

function MarkdownLines({ text }: { text: string }) {
  return (
    <div className="min-w-0 space-y-2 break-words">
      {text
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line, index) => {
          const parts = line.split(/(\[\[[^\]]+\]\]|\[[^\]]+\]\(\/[^()\s]*\))/g);
          const content = parts.map((part, i) => {
            const wiki = /^\[\[([^|\]]+)(?:\|([^\]]+))?\]\]$/.exec(part);
            if (wiki && /^Files\/20\d{2}\/[a-f0-9-]{36}\.[a-z0-9]+$/.test(wiki[1])) return wiki[2] ?? wiki[1];
            if (wiki && validId(wiki[1]))
              return (
                <Link
                  className="inline-flex min-h-11 items-center text-champagne underline"
                  key={i}
                  href={mindHref(wiki[1])}
                >
                  {wiki[2] ?? wiki[1]}
                </Link>
              );
            const link = /^\[([^\]]+)\]\((\/(?!\/)[^()\s]*)\)$/.exec(part);
            if (link && /^\/(?:api\/(?:mind\/files|photos)\/|drives\/|charging\/|money\/report\?)/.test(link[2])) {
              return (
                <a className="inline-flex min-h-11 items-center text-champagne underline" key={i} href={link[2]}>
                  {link[1]}
                </a>
              );
            }
            return part;
          });
          if (line.startsWith("## "))
            return (
              <h2 key={index} className="t-headline mt-4">
                {line.slice(3)}
              </h2>
            );
          return <p key={index}>{content}</p>;
        })}
    </div>
  );
}

export default async function Mind({ searchParams }: { searchParams: Promise<{ q?: string; note?: string }> }) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const id = typeof params.note === "string" ? params.note : "Home";
  const [note, results, state] = await Promise.all([getNote(id), searchVault(query), vaultStatus()]);
  const refs = note ? await backlinks(note.id) : [];
  const groups = Map.groupBy(results, (row) => row.kind);
  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-large-title">Digital mind</h1>
        <nav className="flex flex-wrap gap-3">
          <Link href="/mind/bookmarks" className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1 text-champagne">Time bookmarks</Link>
          <Link href="/mind/eras" className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1 text-champagne">Eras</Link>
          <Link href="/mind/covers" className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1 text-champagne">Daily covers</Link>
          <Link href="/mind/corkboard" className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1 text-champagne">Corkboard</Link>
          <Link href="/mind/files" className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1 text-champagne">
            Files
          </Link>
          <Link href="/settings/digital-mind" className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1 text-champagne">
            Vault settings
          </Link>
        </nav>
      </header>
      <MatchPhoto />
      <search>
      <form action="/mind" className="flex gap-2">
        <input
          name="q"
          aria-label="Search notes"
          type="search"
          defaultValue={query}
          placeholder="Search notes"
          className="min-h-11 min-w-0 flex-1 rounded-xl border bg-surface-2 px-3"
        />
        <button className="min-h-11 rounded-xl border px-4" type="submit">
          Search
        </button>
      </form>
      </search>
      {query && (
        <div data-private>
          <Card title="Search results">
            {results.length ? (
              [...groups].map(([kind, rows]) => (
                <section key={kind} className="my-2">
                  <h3 className="t-headline">{kind}</h3>
                  <ul>
                    {rows.map((row) => (
                      <li key={row.id}>
                        <Link className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1 text-champagne" href={mindHref(row.id)}>
                          {row.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            ) : (
              <p>No notes match your search.</p>
            )}
          </Card>
        </div>
      )}
      {note ? (
        <div data-private>
          <Card title={note.title}>
            <MarkdownLines text={note.body} />
            {note.mine !== null && (
              <div className="mt-4 border-t pt-4">
                <OwnerNotes key={note.id} id={note.id} text={note.mine} />
              </div>
            )}
          </Card>
        </div>
      ) : (
        <Card title={state ? "Note unavailable" : "Your vault is empty"}>
          {state ? (
            <Link href="/mind" className="inline-flex min-h-11 items-center">
              Back to the vault
            </Link>
          ) : (
            <RebuildVault />
          )}
        </Card>
      )}
      {refs.length > 0 && (
        <div data-private>
          <Card title="Backlinks">
            <ul>
              {refs.map((r) => (
                <li key={r.id}>
                  <Link className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1 text-champagne" href={mindHref(r.id)}>
                    {r.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
