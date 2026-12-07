// Chauffeur score: how smoothly a drive was driven, from changes in speed. An estimate: it sees only the speed
// samples TeslaMate saved, not the road or the traffic, so a busy city drive will naturally look rougher.

export type Chauffeur = { score: number; hardAccel: number; hardBrake: number; km: number; samples: number };

const ACCEL_MS2 = 2.5;
const BRAKE_MS2 = -3;

/** t in seconds, speed in km/h (null samples are skipped). Needs 20 usable steps and 3 km, else null. */
export function chauffeurScore(t: number[], speed: (number | null)[], km: number): Chauffeur | null {
  if (km < 3) return null;
  let steps = 0;
  let hardAccel = 0;
  let hardBrake = 0;
  let inHardA = false;
  let inHardB = false;
  for (let i = 1; i < t.length; i++) {
    const a = speed[i - 1];
    const b = speed[i];
    const dt = t[i] - t[i - 1];
    if (a == null || b == null || dt <= 0 || dt > 15) {
      inHardA = inHardB = false;
      continue;
    }
    steps++;
    const acc = (b - a) / 3.6 / dt;
    if (acc > ACCEL_MS2) {
      if (!inHardA) hardAccel++;
      inHardA = true;
    } else inHardA = false;
    if (acc < BRAKE_MS2) {
      if (!inHardB) hardBrake++;
      inHardB = true;
    } else inHardB = false;
  }
  if (steps < 20) return null;
  const per10 = ((hardAccel + hardBrake) / km) * 10;
  return { score: Math.max(0, Math.round(100 - per10 * 12)), hardAccel, hardBrake, km, samples: steps };
}
