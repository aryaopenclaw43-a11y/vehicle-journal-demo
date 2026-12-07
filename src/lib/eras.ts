export type Era = { id: string; day: string; name: string; color: number; source: string };
export const eraColors = ["var(--champagne)", "var(--info)", "var(--good)", "var(--warn)", "var(--family)"];
export const eraOn = (eras: Era[], day: string) => eras.findLast((era) => era.day <= day);
