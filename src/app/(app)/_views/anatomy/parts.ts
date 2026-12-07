// The parts manifest for the Anatomy view (work order 7, D1). Every visible physical part of the exploded render has a stable id,
// a system, a hand-traced shape in the picture's own pixels (1344 x 752) and a spoken label. Four wheels, four doors and four
// brakes are separate parts. The render shows tire and wheel together: each wheel's shape opens the wheel, its tire and its pressure.
// Shapes are traced by hand over the generated picture; the picture is never trusted for positions or labels.

export type SystemId = "body" | "cabin" | "power" | "drive" | "thermal" | "electronics" | "chassis" | "lights";
export const SYSTEMS: { id: SystemId; label: string; blurb: string }[] = [
  { id: "body", label: "Body and glass", blurb: "The shell, glass roof, doors, hood, trunk and charge port door" },
  { id: "cabin", label: "Cabin", blurb: "Seats, dashboard and the central screen" },
  { id: "power", label: "Battery and charging", blurb: "The pack, the low-voltage battery and the charge port" },
  { id: "drive", label: "Drive", blurb: "The drive unit and the axles it turns" },
  { id: "thermal", label: "Heat pump and coolant", blurb: "How the car heats and cools itself and the pack" },
  { id: "electronics", label: "Wiring, computer and sensors", blurb: "The wiring looms and the car computer" },
  { id: "chassis", label: "Suspension, brakes and wheels", blurb: "Four wheels with tires, four brakes, both suspensions" },
  { id: "lights", label: "Lights", blurb: "Headlights and taillights" },
];

export type PartId =
  | "body-shell" | "glass-roof" | "hood" | "trunk-lid" | "door-fl" | "door-rl" | "door-fr" | "door-rr" | "charge-port-door"
  | "seats-front" | "seats-rear" | "dashboard" | "screen"
  | "battery-pack" | "battery-lv" | "drive-unit"
  | "heat-pump" | "coolant-lines"
  | "wiring" | "computer"
  | "suspension-front" | "suspension-rear" | "wheel-fl" | "wheel-fr" | "wheel-rl" | "wheel-rr" | "brake-fl" | "brake-fr" | "brake-rl" | "brake-rr"
  | "headlight-l" | "headlight-r" | "taillight-l" | "taillight-r";

export type Part = { id: PartId; label: string; system: SystemId; d: string; stroke?: number; approx?: boolean };

export const PARTS: Part[] = [
  { id: "glass-roof", label: "Glass roof", system: "body", d: "M898 71 Q931 43 991 31 Q1054 20 1135 25 L1229 29 L1182 54 L1079 81 L932 82 Z" },
  { id: "body-shell", label: "Body shell", system: "body", d: "M469 290 L575 184 Q640 139 704 137 L858 137 L965 198 L976 300 L852 326 L701 328 L554 347 Q474 349 466 321 Z" },
  { id: "hood", label: "Hood", system: "body", d: "M360 250 Q387 229 438 219 L461 216 L532 225 L499 250 L432 264 L365 258 Z" },
  { id: "trunk-lid", label: "Trunk lid", system: "body", d: "M909 162 Q933 138 968 135 Q1015 130 1045 136 L1049 158 Q1034 180 1004 200 L990 204 L962 177 Z" },
  { id: "door-fl", label: "Front left door", system: "body", d: "M104 301 L113 290 Q161 240 205 231 L236 223 L229 350 L110 371 L105 349 Z" },
  { id: "door-rl", label: "Rear left door", system: "body", d: "M241 298 Q246 265 277 245 L327 232 L333 274 L311 346 L245 354 Z" },
  { id: "door-fr", label: "Front right door", system: "body", d: "M1005 298 L1014 279 Q1065 229 1125 219 L1121 344 L1014 366 L1003 347 Z" },
  { id: "door-rr", label: "Rear right door", system: "body", d: "M1134 292 Q1155 236 1202 230 L1218 229 L1221 268 L1211 334 L1140 349 Z" },
  { id: "charge-port-door", label: "Charge port door", system: "body", d: "M1230 265 L1275 265 L1268 285 L1235 290 Z" },
  { id: "dashboard", label: "Dashboard", system: "cabin", d: "M375 388 L452 384 L452 440 L400 440 Z M520 384 L585 380 L580 440 L480 470 L470 440 L520 440 Z" },
  { id: "screen", label: "Central screen", system: "cabin", d: "M455 385 L515 383 L512 414 L458 416 Z" },
  { id: "seats-front", label: "Front seats", system: "cabin", d: "M613 402 Q623 381 655 380 L671 348 L696 341 L715 354 L710 381 L732 376 L750 347 L769 343 L784 361 L779 442 L738 466 L692 471 L666 452 L618 458 Z", approx: true },
  { id: "seats-rear", label: "Rear seat", system: "cabin", d: "M796 394 L820 360 L852 352 L858 344 L878 344 L886 354 L913 354 L919 348 L941 350 L957 365 L946 440 L884 452 L806 447 Z" },
  { id: "battery-pack", label: "Battery pack", system: "power", d: "M532 603 L789 583 L875 627 L882 643 L617 691 L531 649 Z" },
  { id: "battery-lv", label: "Low-voltage battery", system: "power", d: "M711 530 L765 531 L765 565 L713 568 Z" },
  { id: "drive-unit", label: "Drive unit (rear motor)", system: "drive", d: "M1035 520 L1135 520 L1140 575 L1040 585 Z" },
  { id: "heat-pump", label: "Heat pump and radiator", system: "thermal", d: "M165 485 L295 485 L295 572 L170 578 Z" },
  { id: "coolant-lines", label: "Coolant lines", system: "thermal", d: "M296 484 Q330 476 341 504 Q347 537 380 532 L391 520 M295 506 Q323 503 329 526 Q335 552 364 537", stroke: 14 },
  { id: "wiring", label: "Wiring looms", system: "electronics", d: "M389 508 Q438 502 480 493 Q530 495 578 509 L678 506 L751 500 Q829 504 878 493 L938 484 M393 536 Q461 522 499 544 Q545 575 579 550 Q607 500 649 525 L791 539 Q838 548 890 525 L938 514", stroke: 14 },
  { id: "computer", label: "Car computer", system: "electronics", d: "M622 528 L688 530 L688 548 L625 548 Z" },
  { id: "suspension-front", label: "Front suspension", system: "chassis", d: "M269 608 L287 585 L305 550 L307 533 L323 532 L327 551 L316 588 L371 608 L403 599 L409 559 L425 557 L429 603 L445 624 L414 647 L366 639 L295 637 Z", approx: true },
  { id: "suspension-rear", label: "Rear suspension", system: "chassis", d: "M850 590 L880 562 L889 531 L905 530 L906 557 L895 576 L952 587 L976 570 L980 541 L994 543 L999 569 L1006 588 L1024 613 L1008 632 L984 620 L925 620 L887 608 L849 609 Z" },
  { id: "wheel-fl", label: "Front left wheel and tire", system: "chassis", d: "M420 618 L520 620 L520 730 L425 730 Z", approx: true },
  { id: "wheel-fr", label: "Front right wheel and tire", system: "chassis", d: "M70 575 L170 575 L175 685 L75 690 Z", approx: true },
  { id: "wheel-rl", label: "Rear left wheel and tire", system: "chassis", d: "M1020 600 L1115 605 L1112 710 L1025 705 Z", approx: true },
  { id: "wheel-rr", label: "Rear right wheel and tire", system: "chassis", d: "M1180 550 L1270 555 L1268 650 L1185 652 Z", approx: true },
  { id: "brake-fl", label: "Front left brake", system: "chassis", d: "M425 598 L460 598 L460 620 L425 620 Z", approx: true },
  { id: "brake-fr", label: "Front right brake", system: "chassis", d: "M285 595 L320 595 L320 622 L290 622 Z", approx: true },
  { id: "brake-rl", label: "Rear left brake", system: "chassis", d: "M1000 580 L1035 580 L1035 612 L1000 612 Z", approx: true },
  { id: "brake-rr", label: "Rear right brake", system: "chassis", d: "M1172 590 L1202 590 L1202 622 L1172 622 Z", approx: true },
  { id: "headlight-l", label: "Left headlight", system: "lights", d: "M160 425 L170 407 L198 399 L228 397 L211 413 L184 429 L165 432 Z" },
  { id: "headlight-r", label: "Right headlight", system: "lights", d: "M220 430 L243 417 L291 406 L318 400 L312 433 L276 441 L226 441 Z" },
  { id: "taillight-l", label: "Left taillight", system: "lights", d: "M1048 395 L1112 391 L1121 415 L1101 430 L1071 426 L1049 417 Z" },
  { id: "taillight-r", label: "Right taillight", system: "lights", d: "M1130 391 L1164 393 L1196 397 L1200 419 L1173 429 L1143 425 Z" },
];

export const partById = (id: string) => PARTS.find((p) => p.id === id);
