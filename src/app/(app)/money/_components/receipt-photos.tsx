"use client";

import { useEffect, useState } from "react";

import { ImagePlus, X } from "lucide-react";
import { toast } from "@/lib/toast";

import { removePhoto } from "../../drives/actions";

type P = { id: number; filename: string };

/** Item 58: receipt photos on an expense. Images up to 5 MB, kept in a Docker volume, never in the database. */
export function ReceiptPhotos({ expenseId }: { expenseId: number }) {
  const [photos, setPhotos] = useState<P[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () =>
    fetch(`/api/photos/expense/${expenseId}/list`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { photos: P[] }) => setPhotos(j.photos))
      .catch(() => setPhotos([]));
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once per expense
  useEffect(() => {
    void load();
  }, [expenseId]);

  async function upload(file: File) {
    setBusy(true);
    const fd = new FormData();
    fd.set("file", file);
    try {
      const r = await fetch(`/api/photos/expense/${expenseId}`, { method: "POST", body: fd });
      const j = (await r.json()) as { ok: boolean; message?: string };
      if (j.ok) {
        toast.success("Photo added");
        await load();
      } else toast.error(j.message ?? "Couldn't add the photo.");
    } catch {
      toast.error("Couldn't add the photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 border-t border-separator pt-4">
      <p className="t-subhead mb-2 text-text-2">Receipt photos</p>
      <div className="flex flex-wrap gap-3">
        {(photos ?? []).map((p) => (
          <div key={p.id} className="relative">
            {/* biome-ignore lint/performance/noImgElement: private photo served by this app */}
            <img src={`/api/photos/expense/${p.filename}`} alt="Receipt" className="size-20 rounded-[12px] object-cover" />
            <button
              type="button"
              aria-label="Remove photo"
              onClick={async () => {
                if (!window.confirm("Permanently remove this receipt photo from the Journal?")) return;
                const r = await removePhoto("expense", p.id);
                if (r.ok) await load();
                else toast.error(r.message);
              }}
              className="press absolute -top-2 -right-2 grid size-11 place-items-center rounded-full bg-surface-3"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
        <label className="press grid size-20 cursor-pointer place-items-center rounded-[12px] border border-dashed text-text-2 hover:bg-surface-2">
          <ImagePlus className="size-6" aria-hidden />
          <span className="sr-only">Add a receipt photo</span>
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>
    </div>
  );
}
