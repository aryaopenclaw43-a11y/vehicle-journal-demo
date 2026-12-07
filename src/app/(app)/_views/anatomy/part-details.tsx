import { CUTOUTS } from "./cutouts";

const DETAILS: Record<string, readonly (readonly [string, string])[]> = {
  "body-shell": [
    ["bumper-front-cover", "Front bumper cover"],
    ["bumper-rear-cover", "Rear bumper cover"],
    ["bumper-beam-front", "Front bumper beam"],
    ["bumper-beam-rear", "Rear bumper beam"],
    ["fender-l", "Left front fender"],
    ["fender-liner", "Fender liner"],
    ["grille-lower", "Lower grille"],
    ["pillar-a-l", "Left A-pillar trim"],
    ["pillar-b-l", "Left B-pillar"],
    ["pillar-c-l", "Left C-pillar trim"],
    ["quarter-panel-l", "Left rear quarter panel"],
    ["rocker-panel-l", "Left rocker panel"],
    ["side-marker", "Side marker housing"],
    ["tow-eye-cover", "Tow eye cover"],
  ],
  "door-fl": [
    ["door-card-front", "Front door trim"],
    ["door-glass-front", "Front door glass"],
    ["door-handle-front", "Front door handle"],
    ["door-hinge", "Door hinge"],
    ["door-latch", "Door latch"],
    ["door-seal", "Door seal"],
    ["door-speaker", "Door speaker"],
    ["window-regulator", "Window regulator"],
  ],
  "door-rl": [
    ["door-card-rear", "Rear door trim"],
    ["door-glass-rear", "Rear door glass"],
    ["door-handle-rear", "Rear door handle"],
  ],
  "hood": [
    ["frunk-tray", "Front trunk tub"],
    ["hood-hinge", "Hood hinge"],
    ["hood-strut", "Hood strut"],
  ],
  "trunk-lid": [
    ["spoiler-lip", "Trunk lip"],
    ["trunk-liner", "Trunk liner"],
    ["trunk-strut", "Trunk strut"],
  ],
  "underbody": [
    ["jack-pad", "Illustrative jack-point pad"],
    ["subframe-front", "Front subframe"],
    ["subframe-rear", "Rear subframe"],
    ["underbody-aero-front", "Front underbody panel"],
    ["underbody-aero-rear", "Rear underbody panel"],
  ],
  "dashboard": [
    ["air-vent-front", "Vent detail"],
    ["airbag-module", "Dashboard airbag illustration"],
    ["glovebox", "Glovebox"],
    ["hvac-unit", "Cabin HVAC unit"],
    ["pedal-set", "Pedals"],
  ],
  "seats-front": [
    ["carpet-front", "Front carpet"],
    ["floor-mat", "Floor mat"],
    ["seatbelt-front", "Front seat belt"],
    ["b-pillar-trim", "Interior B-pillar trim"],
    ["scuff-plate", "Door sill trim"],
  ],
  "seats-rear": [
    ["carpet-rear", "Rear carpet"],
  ],
  "glass-roof": [
    ["headliner", "Headliner"],
  ],
  "glass-windshield": [
    ["mirror-interior", "Interior mirror"],
    ["sun-visor", "Sun visor"],
    ["windshield-seal", "Windshield seal"],
  ],
  "steering-wheel": [
    ["steering-column", "Steering column"],
  ],
  "wiper-l": [
    ["washer-nozzle", "Washer nozzle"],
    ["wiper-motor-linkage", "Wiper motor and linkage"],
  ],
};

export function PartDetails({ id }: { id: string }) {
  const door = id === "door-fr" ? "door-fl" : id === "door-rr" ? "door-rl" : id;
  const group = door === "wiper-r" ? "wiper-l" : door;
  const pictures = DETAILS[group]?.filter(([slug]) => CUTOUTS.has(slug));
  if (!pictures?.length) return null;
  return (
    <details className="mt-3 rounded-xl border p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-medium">Component illustrations</summary>
      <p className="t-footnote mb-2 text-text-2">Highland-inspired illustrations. Shapes and fitment may vary.</p>
      <ul className="grid grid-cols-2 gap-2">
        {pictures.map(([slug, label]) => (
          <li key={slug} className="rounded-xl border bg-surface-2 p-2 text-center">
            {/* biome-ignore lint/performance/noImgElement: small local transparent cut-out */}
            <img src={`/views/anatomy/parts/${slug}.webp`} alt="" loading="lazy" decoding="async" className="mx-auto h-20 w-full object-contain" />
            <span className="t-footnote text-text-2">{label}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function PartIllustration({ id, label }: { id: string; label: string }) {
  if (!CUTOUTS.has(id)) return null;
  return (
    <figure className="mt-3 overflow-hidden rounded-2xl border bg-surface-2 p-3">
      {/* biome-ignore lint/performance/noImgElement: local transparent cut-out */}
      <img src={`/views/anatomy/parts/${id}.webp`} alt={label} loading="lazy" decoding="async" className="mx-auto max-h-56 w-auto max-w-full object-contain" />
      <figcaption className="t-footnote mt-2 text-center text-text-3">Generated illustration of a Highland part.</figcaption>
    </figure>
  );
}
