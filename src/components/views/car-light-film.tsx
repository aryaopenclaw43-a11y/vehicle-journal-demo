import { readyClip } from "@/lib/clip-source";

import { IllustrationClip } from "./illustration-clip";

export function CarLightFilm({ rear }: { rear: boolean }) {
  const still = rear ? "taillight" : "front-right";
  return (
    <IllustrationClip
      poster={`/views/car/closeups/${still}-1920.webp`}
      smallPoster={`/views/car/closeups/${still}-960.webp`}
      alt={rear ? "Highland taillight illustration" : "Highland front-right light illustration"}
      clip={readyClip("clips-car", rear ? "V28-taillight-sweep" : "V29-turn-signals")}
      label={rear ? "taillight sweep" : "turn signals"}
      caption={rear ? "An illustrated taillight sweep." : "An illustrated turn-signal sequence."}
    />
  );
}
