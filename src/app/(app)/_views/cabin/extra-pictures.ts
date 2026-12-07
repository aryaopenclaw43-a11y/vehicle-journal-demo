import type { StripPicture } from "@/components/views/picture-strip";

export const EXTRA_PICTURES: StripPicture[] = [
  ["ex1-cabin-passenger-night", "Dashboard from the passenger seat at night"],
  ["ex2-cabin-passenger-day", "Dashboard from the passenger seat in daylight"],
  ["ex3-cabin-phone-pad", "Phone charging pad in the centre console"],
  ["ex4-starry-glass-roof", "Night sky through the glass roof"],
  ["ex5-cabin-open-door", "Black cabin seen through the open door"],
].map(([id, label]) => ({
  src: `/views/cabin-garage-extra/${id}`,
  alt: label,
  caption: `${label}. A generated illustration.`,
  widths: [1344, 720],
}));
