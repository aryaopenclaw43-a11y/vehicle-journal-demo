/** Every keyboard shortcut in one list (work order 8, item 129). The Key map sheet (press ?) draws from this list. Add a shortcut here when you add one in the app. */
export type Shortcut = { keys: string; does: string };
export const SHORTCUTS: { group: string; items: Shortcut[] }[] = [
  {
    group: "Everywhere",
    items: [
      { keys: "Ctrl K  or  ⌘ K", does: "Open the command bar (search, jump, do things)" },
      { keys: "?", does: "Show this key map" },
      { keys: "B (hold)", does: "Show the bones: the page turns to blueprint and each figure shows its formula and inputs; release to return" },
      { keys: "F", does: "Show a focused card full screen where the browser supports it; Esc returns" },
      { keys: "Esc", does: "Close a panel; inside a Home view, go back to the default view; in a 3D room, step back one level" },
    ],
  },
  {
    group: "The View Dial",
    items: [
      { keys: "← → ↑ ↓", does: "Move between views in the open dial" },
      { keys: "Enter", does: "Choose the highlighted view" },
    ],
  },
  {
    group: "The walk-in Garage (3D)",
    items: [
      { keys: "W A S D", does: "Walk (the arrow keys also walk and turn)" },
      { keys: "Shift", does: "Run" },
      { keys: "C", does: "Crouch while held" },
      { keys: "E", does: "Open what you are looking at" },
      { keys: "F", does: "Get in the car (next to the driver's door)" },
      { keys: "M", does: "Model view from above; M again returns" },
      { keys: "H", does: "Back to the doorway, in the room" },
      { keys: "1 to 9", does: "Jump to a named viewpoint" },
      { keys: "Tab", does: "Step through the objects" },
      { keys: "L", does: "Open the list of objects" },
    ],
  },
];
