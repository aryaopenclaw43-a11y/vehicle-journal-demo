import "server-only";

export function telegramConfigured() {
  return false;
}

export async function sendMessage(_text: string): Promise<never> {
  throw new Error("External notifications are disabled in the standalone demo.");
}

export async function sendDocument(_bytes: Uint8Array, _filename: string, _caption: string): Promise<never> {
  throw new Error("External document delivery is disabled in the standalone demo.");
}
