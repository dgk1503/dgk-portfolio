/**
 * The whole journey is a single scalar: scroll progress p (0..1).
 * KEYS maps p -> distance travelled along the wormhole (arc length, world units)
 * with a cubic Hermite spline, so dwell / fly-through / warp phases have
 * hand-tuned velocity instead of a constant scroll speed.
 */
export const STATIONS = [140, 250, 360]; // arc position of each project gate
export const END_ARC = 508; // the light at the end
export const DWELL = 16; // camera distance from a gate while reading it
export const TOTAL_VH = 1500; // scroll length in viewport heights

// [progress, arc, slope (arc units per unit of progress)]
export const KEYS: [number, number, number][] = [
  [0, 0, 6],
  [0.04, 2, 45],
  [0.115, STATIONS[0] - DWELL, 28], // arrive at 01
  [0.225, STATIONS[0] - DWELL + 4, 40], // leave dwell
  [0.255, STATIONS[0] + 8, 700], // burst through
  [0.3, STATIONS[1] - DWELL, 28], // arrive at 02
  [0.41, STATIONS[1] - DWELL + 4, 40],
  [0.44, STATIONS[1] + 8, 700],
  [0.485, STATIONS[2] - DWELL, 28], // arrive at 03
  [0.595, STATIONS[2] - DWELL + 4, 40],
  [0.625, STATIONS[2] + 8, 700],
  [0.8, END_ARC - 18, 160], // long flight toward the light
  [0.93, END_ARC - 5, 10],
  [1, END_ARC - 4.5, 0],
];

// Where each project reads clearly (dwell window in progress)
export const DWELLS: [number, number][] = [
  [0.115, 0.225],
  [0.3, 0.41],
  [0.485, 0.595],
];

// Interlude phrases fly past between the gates
export const INTERLUDES: { range: [number, number]; text: string; next: string }[] = [
  { range: [0.045, 0.115], text: 'Three worlds,<br/><em>one way in.</em>', next: 'Next — Open Cafe' },
  { range: [0.25, 0.3], text: 'Quiet,<br/><em>by design.</em>', next: 'Next — Vault' },
  { range: [0.435, 0.485], text: 'Less noise.<br/><em>More room.</em>', next: 'Next — VSync' },
  { range: [0.625, 0.8], text: 'One more<br/><em>door.</em>', next: 'Next — Contact' },
];

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function arcAt(p: number) {
  p = clamp(p);
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
  const [p0, a0, m0] = KEYS[i];
  const [p1, a1, m1] = KEYS[i + 1];
  const h = p1 - p0;
  const t = clamp((p - p0) / h);
  const t2 = t * t, t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * a0 +
    (t3 - 2 * t2 + t) * h * m0 +
    (-2 * t3 + 3 * t2) * a1 +
    (t3 - t2) * h * m1
  );
}

export const dwellP = (i: number) => (DWELLS[i][0] + DWELLS[i][1]) / 2;
