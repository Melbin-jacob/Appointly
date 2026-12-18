import { qrSvgDocument } from '@/lib/qr';
import { bookingLink } from '@/server/booking-link';
import { getSessionContext } from '@/server/session';

export const dynamic = 'force-dynamic';

/** GET /admin/setup/qr — the signed-in business's booking-link QR code as a printable SVG download. */
export async function GET(): Promise<Response> {
  const biz = (await getSessionContext())?.business;
  if (!biz) return new Response(null, { status: 401 });
  return new Response(qrSvgDocument(bookingLink(biz.slug)), {
    headers: {
      'content-type': 'image/svg+xml',
      'content-disposition': `attachment; filename="booking-qr-${biz.slug}.svg"`,
      'cache-control': 'private, no-store',
    },
  });
}
