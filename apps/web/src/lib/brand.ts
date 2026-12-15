/**
 * POD brand mark: a bold "P" made of a checkered finish flag on a yellow pole, leaning forward like a runner,
 * with the Race Day hard ink shadow, on a cobalt "track" tile. One source for the header, favicon, app icons and OG images.
 * Geometry is on a 64×64 grid.
 */
export const BRAND = { track: "#2637d4", ink: "#0f1330", flag: "#ffd23f", white: "#ffffff", paper: "#f3f5fb" } as const;

type MarkOpts = {
  /** unique id for the clip path (several marks can be on one page) */
  id?: string;
  /** checker cells across the flag: 4 for normal sizes, 3 for tiny favicons */
  cells?: 3 | 4;
  /** "tile" = rounded cobalt tile, "square" = full-bleed cobalt (apple icon / maskable), "none" = flag only */
  bg?: "tile" | "square" | "none";
  /** scale the flag inside the tile (default 1.1); used for maskable icons that need a safe zone */
  scale?: number;
};

export function podMarkSvg({ id = "podm", cells = 4, bg = "tile", scale = 1.1 }: MarkOpts = {}): string {
  const { track, ink, flag, white } = BRAND;
  const fx = 24, fy = 12, w = 28, h = 28, r = h / 2, s = w / cells;
  const D = `M${fx} ${fy}H${fx + w - r}A${r} ${r} 0 0 1 ${fx + w - r} ${fy + h}H${fx}Z`;
  const inD = (x: number, y: number) => x <= fx + w - r || Math.hypot(x - (fx + w - r), y - (fy + r)) <= r;
  let squares = "";
  for (let row = 0; row * s < h; row++)
    for (let c = 0; c < cells; c++)
      // skip cells whose centre falls outside the rounded end (they would show as thin slivers)
      if ((row + c) % 2 && inD(fx + (c + 0.5) * s, fy + (row + 0.5) * s)) squares += `<rect x="${fx + c * s}" y="${fy + row * s}" width="${s}" height="${s}"/>`;
  const pole = `<rect x="13" y="9" width="10" height="46" rx="5"`;
  const back =
    bg === "tile" ? `<rect width="64" height="64" rx="16" fill="${track}"/>` : bg === "square" ? `<rect width="64" height="64" fill="${track}"/>` : "";
  // skew -10° about the vertical centre, nudged right so the leaning mark sits optically centred in the tile
  const t = `translate(32 32) scale(${scale}) translate(-32 -32) translate(6.6 0) skewX(-10)`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<defs><clipPath id="${id}"><path d="${D}"/></clipPath></defs>${back}` +
    `<g transform="${t}">` +
    // hard shadow (Race Day "sticker" offset)
    `<g fill="${ink}" transform="translate(0 3)">${pole}/><path d="${D}"/></g>` +
    // flag: ink base + white squares, clipped to the D shape
    `<path d="${D}" fill="${ink}"/><g clip-path="url(#${id})" fill="${white}">${squares}</g>` +
    `<path d="${D}" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>` +
    `${pole} fill="${flag}" stroke="${ink}" stroke-width="2.5"/>` +
    `</g></svg>`
  );
}

export const podMarkDataUri = (o?: MarkOpts) => `data:image/svg+xml;base64,${Buffer.from(podMarkSvg(o)).toString("base64")}`;
