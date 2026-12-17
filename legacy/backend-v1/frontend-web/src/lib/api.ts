// src/lib/api.ts
const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export async function getBusinessProfile(slug: string) {
  const res = await fetch(`${BASE}/businesses/${slug}/public`, {
    next: { revalidate: 60 }, // ISR — revalidate every 60s
  });
  if (!res.ok) return null;
  return res.json();
}

export async function getAvailableSlots(businessId: string, date?: string) {
  const params = date ? `?date=${date}` : '';
  const res = await fetch(`${BASE}/slots/${businessId}/available${params}`, {
    cache: 'no-store', // always fresh for slots
  });
  if (!res.ok) return [];
  const data = await res.json();
  return data.slots || [];
}

export async function createAppointment(payload: {
  business_id: string;
  slot_id:     string;
  name:        string;
  phone:       string;
  email:       string;
  note?:       string;
}) {
  const res = await fetch(`${BASE}/appointments`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Booking failed');
  return data;
}
