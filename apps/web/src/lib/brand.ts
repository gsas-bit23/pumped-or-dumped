/**
 * POD brand mark: a bold "P" whose stem is a yellow flag pole and whose bowl is a checkered finish flag with an
 * open counter, leaning forward like a runner, with the Race Day hard ink shadow, on a cobalt "track" tile.
 * One source for the header, footer, favicon, app icons and OG images. Geometry is on a 64×64 grid.
 *
 * Two levels of detail share one silhouette:
 * - "full": the bowl is a fine checker aligned to the bowl's bands (no slivers). Use at ≥ 36px.
 * - "simple": plain white bowl with a slightly thicker band. Use at 16–32px (favicons, footer), where a checker
 *   would blur to grey and weaken the P.
 */
export const BRAND = { track: "#2637d4", ink: "#0f1330", flag: "#ffd23f", white: "#ffffff", paper: "#f3f5fb" } as const;

type MarkOpts = {
  /** unique id for the clip path (several marks can be on one page) */
  id?: string;
  /** "full" (checkered bowl, default) or "simple" (plain bowl for tiny sizes) */
  detail?: "full" | "simple";
  /** "tile" = rounded cobalt tile, "square" = full-bleed cobalt (apple icon / maskable), "none" = mark only */
  bg?: "tile" | "square" | "none";
  /** scale the P inside the tile; maskable icons use < 1 for the safe zone */
  scale?: number;
};

const SW = 3; // one outline weight everywhere
const SKEW = -10;

export function podMarkSvg({ id = "podm", detail = "full", bg = "tile", scale }: MarkOpts = {}): string {
  const { track, ink, flag, white } = BRAND;
  const simple = detail === "simple";
  const k = scale ?? (simple ? 1.06 : 1);
  // stem (flag pole)
  const top = 10, bot = 54, sx = 14, stemW = 12, sxe = sx + stemW;
  // bowl: two bands around a rounded counter; outer and counter arcs are concentric
  const band = simple ? 10 : 9, cH = simple ? 12 : 14, bowlW = 30;
  const H = 2 * band + cH, r = H / 2, ox = sxe + bowlW - r, ci = cH / 2, cy = top + band;
  const ring =
    `M${sx + 4} ${top}H${ox}A${r} ${r} 0 0 1 ${ox} ${top + H}H${sx + 4}Z` +
    `M${sxe} ${cy}H${ox}A${ci} ${ci} 0 0 1 ${ox} ${cy + cH}H${sxe}Z`;
  let squares = "";
  if (!simple) {
    // rows: each band split in two, the counter zone split in two (only visible on the arc)
    const rows = [top, top + band / 2, top + band, cy + cH / 2, cy + cH, cy + cH + band / 2, top + H];
    const n = Math.round(bowlW / (band / 2)), cw = bowlW / n;
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < n; j++)
        if ((i + j) % 2 === 0) squares += `<rect x="${sxe + j * cw}" y="${rows[i]}" width="${cw}" height="${rows[i + 1] - rows[i]}"/>`;
  }
  const stem = `<rect x="${sx}" y="${top}" width="${stemW}" height="${bot - top}" rx="3"`;
  const shadow = 2;
  const back =
    bg === "tile" ? `<rect width="64" height="64" rx="16" fill="${track}"/>` : bg === "square" ? `<rect width="64" height="64" fill="${track}"/>` : "";
  // centre the P (incl. its shadow) in the tile, then lean it forward about that centre
  const t = `translate(32 32) scale(${k}) skewX(${SKEW}) translate(${-(sx + ox + r) / 2} ${-(top + bot + shadow) / 2})`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${back}` +
    (squares ? `<defs><clipPath id="${id}"><path d="${ring}" clip-rule="evenodd"/></clipPath></defs>` : "") +
    `<g transform="${t}">` +
    // hard shadow (Race Day "sticker" offset)
    `<g fill="${ink}" transform="translate(0 ${shadow})"><path d="${ring}" fill-rule="evenodd"/>${stem}/></g>` +
    `<path d="${ring}" fill-rule="evenodd" fill="${white}"/>` +
    (squares ? `<g clip-path="url(#${id})" fill="${ink}">${squares}</g>` : "") +
    `<path d="${ring}" fill-rule="evenodd" fill="none" stroke="${ink}" stroke-width="${SW}" stroke-linejoin="round"/>` +
    `${stem} fill="${flag}" stroke="${ink}" stroke-width="${SW}"/>` +
    `</g></svg>`
  );
}

export const podMarkDataUri = (o?: MarkOpts) => `data:image/svg+xml;base64,${Buffer.from(podMarkSvg(o)).toString("base64")}`;
