/**
 * An invisible marker for the robot checker (scripts/visual-check.mjs). It holds one of the page's main numbers, so a
 * change that moves a figure by accident is caught. It draws nothing and takes no space.
 */
export function Check({ name, value }: { name: string; value: string | number | null | undefined }) {
  return (
    <span hidden data-check={name}>
      {value == null ? "" : String(typeof value === "number" ? Math.round(value * 100) / 100 : value)}
    </span>
  );
}
