'use client';

import type { MemberRole } from '@appointly/shared';
import { createContext, type ReactNode, useContext } from 'react';

export interface ActiveBusiness {
  businessId: string;
  name: string;
  slug: string;
  role: MemberRole;
  /** The caller's own staff row in this business, if they are also listed as staff. */
  staffId: string | null;
  timezone: string;
}

const Ctx = createContext<ActiveBusiness | null>(null);

/** The business the signed-in user is working in (D-01: the first membership in the MVP). */
export function ActiveBusinessProvider({ value, children }: { value: ActiveBusiness; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** For client screens: pass `businessId` to every `api.call` (sent as `X-Business-Id`). */
export function useActiveBusiness(): ActiveBusiness {
  const v = useContext(Ctx);
  if (!v) throw new Error('useActiveBusiness must be used inside the admin shell');
  return v;
}
