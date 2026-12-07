// Shared between server and browser (no server imports here).
export type LiveValue = { value: string; at: string };
export type LiveSnapshot = {
  connected: boolean;
  lastMessageAt: string | null;
  values: Record<string, LiveValue>;
};
