import "server-only";

const message = "Host backups are unavailable in the standalone demo.";

export async function backupStatus() {
  return { state: "missing", message, at: null, file: null, sizeMB: null } as {
    state: "ok" | "late" | "failed" | "missing"; message: string;
    at: Date | null; file: string | null; sizeMB: number | null;
  };
}

export async function copyStatus() {
  return { state: "never", message, at: null, days: null, folder: null } as {
    state: "ok" | "old" | "failed" | "never"; message: string;
    at: Date | null; days: number | null; folder: string | null;
  };
}

export async function packStatus() {
  return { ...await copyStatus(), files: null, sizeMB: null } as Awaited<ReturnType<typeof copyStatus>> & {
    files: number | null; sizeMB: number | null;
  };
}
