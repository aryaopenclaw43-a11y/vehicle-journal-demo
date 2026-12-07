/** How to use the 3D rooms: how to move, the keys, how to leave (work order 9, F1). Plain text; nothing here depends on the car's data. */
const ROWS: { title: string; lines: string[] }[] = [
  {
    title: "Garage: walk in",
    lines: [
      "Open the Garage view and press Step inside, or use the command bar: Walk in. You come in through the doorway.",
      "Click the room once to look around with the mouse. W A S D walk, Shift runs, C crouches. Esc lets the mouse go.",
      "Aim at something and press E (or click) to open it. Stand by the driver's door and press F to get in the car, which opens the Cabin.",
      "On a phone: the left thumb walks, the right thumb looks, a tap opens what you tap.",
      "Keys 1 to 5 put you at a spot (the door, the bench, the trophy shelf, the charger, the tire rack). H goes back to the doorway. Tab steps through the objects and L opens the plain list: no mouse needed.",
      "The garage starts bare and grows as the car is paid off. A faint chalk outline marks what comes next. Settings > Appearance and motion can show the full garage at once.",
    ],
  },
  {
    title: "Cabin: sit inside",
    lines: [
      "Open the Cabin view and press Sit inside (3D), or use the command bar: Sit inside.",
      "Drag (or use the arrow keys) to look around, scroll or press plus and minus to zoom. Tap the screen, the mirror, the glovebox and the rest to open them.",
      "Keys 1 to 3 choose the driver, passenger or rear seat. L leans toward the centre screen. F gets out into the garage.",
    ],
  },
  {
    title: "Anatomy: take it apart",
    lines: [
      "Open the Anatomy view and press Step inside (3D), or use the command bar: Take it apart.",
      "Take apart and Assemble slide every part along its own line; the Explode slider scrubs it by hand. Pick a system to keep it solid and fade the rest.",
      "Every part opens from the list at the bottom as well as from the scene.",
    ],
  },
  {
    title: "Turntable",
    lines: ["The car alone on a dark floor: on the Board's showroom (Step inside), and as a kiosk face (Kiosk, then Garage 3D). Drag, or use the left and right arrow keys or the Turn buttons."],
  },
  {
    title: "Leaving, and when 3D is off",
    lines: [
      "Esc always goes back one level: what is open, then the room, then the picture. Every room also has a Back to the picture button.",
      "Settings > Appearance and motion > 3D rooms: Auto, High, Low or Off. Low is the lightest; Off keeps only the pictures. With Background motion off nothing turns or glides by itself.",
      "If this browser cannot draw 3D, every room says so in one line and the picture stays.",
    ],
  },
];

export function ThreeDHelp() {
  return (
    <div className="flex flex-col gap-5">
      {ROWS.map((r) => (
        <section key={r.title} className="rounded-2xl border bg-surface-1 p-4">
          <h2 className="t-headline">{r.title}</h2>
          <ul className="mt-2 grid gap-2">
            {r.lines.map((l) => (
              <li key={l} className="t-subhead text-text-2">{l}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
