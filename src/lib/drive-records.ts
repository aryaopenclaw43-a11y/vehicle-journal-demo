/** Record-breaking drives, using only finite, positive recorded values. */
export function driveRecords<T extends { id: number; start: Date; km: number; minutes: number }>(drives: T[]) {
  const ordered = [...drives].sort((a, b) => a.start.getTime() - b.start.getTime() || a.id - b.id);
  let distance = 0;
  let duration = 0;
  const records: { drive: T; distance: boolean; duration: boolean }[] = [];
  for (const drive of ordered) {
    const longer = Number.isFinite(drive.km) && drive.km > distance;
    const later = Number.isFinite(drive.minutes) && drive.minutes > duration;
    if (longer) distance = drive.km;
    if (later) duration = drive.minutes;
    if (longer || later) records.push({ drive, distance: longer, duration: later });
  }
  return records;
}
