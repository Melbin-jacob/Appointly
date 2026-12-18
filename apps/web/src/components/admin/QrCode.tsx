import { qrPath } from '@/lib/qr';

/** QR code as inline SVG (server-rendered; dark on white in both themes so it always scans). */
export function QrCode({
  value,
  label,
  className = '',
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const { size, d } = qrPath(value);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      shapeRendering="crispEdges"
      className={`rounded-control bg-white ${className}`}
    >
      <path d={d} fill="#000" />
    </svg>
  );
}
