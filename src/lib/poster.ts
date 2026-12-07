// G5 (17): a minimalist poster drawn on a canvas in the browser. Nothing is uploaded: the PNG is made here and either downloaded
// or sent to this PC's own Digital mind. The serif face is the system's, as everywhere else in the app.

export type PosterInput = {
  title: string;
  /** Used instead of the title in privacy mode, when the title names places. */
  privateTitle?: string;
  /** For example the date. */
  sub?: string;
  /** Distance, energy and so on, one short line each. */
  lines?: string[];
  /** The route as longitude and latitude. Omit for a poster without a line (a milestone). */
  route?: { lon: number[]; lat: number[] } | null;
  /** From and to names; left out in privacy mode. */
  places?: [string, string] | null;
  /** Approved same-origin Scene used as a film-poster backdrop. */
  scene?: string;
};

const W = 1200;
const H = 1600;
const SERIF = 'ui-serif, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

export async function renderPoster(p: PosterInput): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (!g) throw new Error("This browser can't draw the poster.");
  g.fillStyle = "#08090b";
  g.fillRect(0, 0, W, H);

  if (p.scene) {
    const picture = new Image();
    picture.src = p.scene;
    await picture.decode().catch(() => { throw new Error("The poster scene could not be loaded."); });
    const scale = Math.max(W / picture.naturalWidth, H / picture.naturalHeight);
    const width = picture.naturalWidth * scale;
    const height = picture.naturalHeight * scale;
    g.drawImage(picture, (W - width) / 2, (H - height) / 2, width, height);
    const shade = g.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, "#08090bf0");
    shade.addColorStop(0.33, "#08090b12");
    shade.addColorStop(0.66, "#08090b24");
    shade.addColorStop(1, "#08090bf7");
    g.fillStyle = shade;
    g.fillRect(0, 0, W, H);
  }

  // The route, fitted to a square in the middle: one gold line on black.
  const r = p.route;
  if (r && r.lon.length > 1) {
    const midLat = (Math.min(...r.lat) + Math.max(...r.lat)) / 2;
    const k = Math.cos((midLat * Math.PI) / 180);
    const xs = r.lon.map((x) => x * k);
    const ys = r.lat.map((y) => -y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const box = 900;
    const scale = Math.min(box / Math.max(x1 - x0, 1e-9), box / Math.max(y1 - y0, 1e-9));
    const ox = (W - (x1 - x0) * scale) / 2 - x0 * scale;
    const oy = 330 + (box - (y1 - y0) * scale) / 2 - y0 * scale;
    const draw = (width: number, color: string, blur: number) => {
      g.save();
      g.lineJoin = "round";
      g.lineCap = "round";
      g.lineWidth = width;
      g.strokeStyle = color;
      g.shadowColor = color;
      g.shadowBlur = blur;
      g.beginPath();
      xs.forEach((x, i) => {
    if (i) g.lineTo(x * scale + ox, ys[i] * scale + oy);
    else g.moveTo(x * scale + ox, ys[i] * scale + oy);
  });
      g.stroke();
      g.restore();
    };
    draw(14, "rgba(216,194,157,0.25)", 30);
    draw(5, "#d8c29d", 8);
    draw(2, "#fff6e1", 0);
    for (const i of [0, xs.length - 1]) {
      g.fillStyle = i ? "#fff6e1" : "#d8c29d";
      g.beginPath();
      g.arc(xs[i] * scale + ox, ys[i] * scale + oy, 9, 0, Math.PI * 2);
      g.fill();
    }
  } else if (!p.scene) {
    g.strokeStyle = "rgba(216,194,157,0.5)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(W / 2, 780, 260, 0, Math.PI * 2);
    g.stroke();
  }

  g.textAlign = "center";
  g.fillStyle = "#f4f1ea";
  g.font = `300 78px ${SERIF}`;
  g.fillText(p.title, W / 2, 190, W - 160);
  if (p.sub) {
    g.fillStyle = "#b6b2aa";
    g.font = `400 36px ${SERIF}`;
    g.fillText(p.sub, W / 2, 255, W - 160);
  }
  g.fillStyle = "#d8c29d";
  g.font = `400 40px ${SERIF}`;
  let y = 1340;
  for (const line of p.lines ?? []) {
    g.fillText(line, W / 2, y, W - 160);
    y += 58;
  }
  if (p.places) {
    g.fillStyle = "#b6b2aa";
    g.font = `400 34px ${SERIF}`;
    g.fillText(`${p.places[0]}  →  ${p.places[1]}`, W / 2, 1500, W - 160);
  }
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Couldn't make the picture."))), "image/png"));
}
