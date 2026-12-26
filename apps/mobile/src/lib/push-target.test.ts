import { pushTarget } from './push-target';

describe('pushTarget', () => {
  it('sends staff to Requests (show-up card lives there)', () => {
    expect(pushTarget({ kind: 'showup_prompt', appointmentId: 'a1' }, 'staff')).toBe('/staff');
  });
  it('opens the booking for an owner, else the dashboard', () => {
    expect(pushTarget({ kind: 'requested', appointmentId: 'a1' }, 'owner')).toEqual({
      pathname: '/booking/[id]',
      params: { id: 'a1' },
    });
    expect(pushTarget({ kind: 'trial_ended' }, 'owner')).toBe('/owner');
  });
  it('falls back to Home for junk data or no membership', () => {
    expect(pushTarget(null, 'owner')).toBe('/owner');
    expect(pushTarget({ appointmentId: 7 }, undefined)).toBe('/');
  });
});
