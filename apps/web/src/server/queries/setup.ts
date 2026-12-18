import 'server-only';

import type { Db } from '../supabase';

/** What a new business still lacks before customers can book (dashboard card, share step). RLS applies. */
export async function setupStatus(db: Db, businessId: string): Promise<{ services: number; staff: number }> {
  const [services, staff] = await Promise.all([
    db
      .from('services')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('is_active', true),
    db
      .from('staff')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('is_active', true),
  ]);
  if (services.error) throw services.error;
  if (staff.error) throw staff.error;
  return { services: services.count ?? 0, staff: staff.count ?? 0 };
}

export const isBookable = (s: { services: number; staff: number }) => s.services > 0 && s.staff > 0;
