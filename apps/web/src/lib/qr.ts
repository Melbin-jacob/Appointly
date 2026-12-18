import { encode } from 'uqr';

/** Light modules around the code, as the QR spec asks (scanners need the margin). */
export const QR_QUIET_ZONE = 4;

/**
 * A QR code as one SVG path (`M x y h1 v1 h-1 z` per dark module) plus the viewBox size including the quiet
 * zone. Rendered by React (no innerHTML) and by the SVG download route.
 */
export function qrPath(text: string): { size: number; d: string } {
  const { data } = encode(text, { ecc: 'M', border: 0 });
  const parts: string[] = [];
  data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) parts.push(`M${x + QR_QUIET_ZONE} ${y + QR_QUIET_ZONE}h1v1h-1z`);
    });
  });
  return { size: data.length + QR_QUIET_ZONE * 2, d: parts.join('') };
}

/** Standalone SVG document (for download / print). `text` is only encoded, never embedded. */
export function qrSvgDocument(text: string): string {
  const { size, d } = qrPath(text);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(size)} ${String(size)}" width="1024" height="1024" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
