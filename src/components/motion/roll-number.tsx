"use client";

/**
 * H2 (14): a number whose digits roll one by one, like a mechanical odometer, when a live value changes. Only the digits
 * that changed move. With Background motion off or reduced motion the CSS makes the change instant, so nothing is lost.
 * Screen readers get the plain text; the rolling strips are hidden from them.
 */
export function RollNumber({ text, className }: { text: string; className?: string }) {
  return (
    <span className={`roll ${className ?? ""}`} role="img" aria-label={text}>
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={`${text.length - i}`} className="roll-col" aria-hidden="true">
            <span className="roll-strip" style={{ transform: `translateY(-${Number(ch)}em)` }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={`${text.length - i}`} aria-hidden="true">
            {ch}
          </span>
        ),
      )}
    </span>
  );
}
