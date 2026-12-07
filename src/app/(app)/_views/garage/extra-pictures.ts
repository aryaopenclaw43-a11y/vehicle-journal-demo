import type { StripPicture } from "@/components/views/picture-strip";

export const EXTRA_PICTURES: StripPicture[] = [
  ["ex6-garage-dawn", "Garage at dawn"],
  ["ex7-garage-plugged", "Parked car plugged into the wall charger"],
  ["ex8-garage-door-half-open", "Garage with the door halfway open"],
  ["ex9-garage-back-corner", "Garage seen from the back corner"],
  ["ex10-garage-snow-window", "Snow outside the garage window"],
  ["ex11-garage-rain-window", "Rain on the garage window"],
].map(([id, label]) => ({
  src: `/views/cabin-garage-extra/${id}`,
  alt: label,
  caption: `${label}. A generated illustration.`,
  widths: [1344, 720],
}));
