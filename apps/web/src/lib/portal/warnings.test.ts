import { en } from '@appointly/shared/copy';
import { describe, expect, it } from 'vitest';

import { warningText } from './warnings';

describe('warningText', () => {
  it('maps each availability code to its warning', () => {
    expect(warningText('STAFF_OFF')).toBe(en.portal.warnings.STAFF_OFF);
    expect(warningText('SHOP_CLOSED')).toBe(en.portal.warnings.SHOP_CLOSED);
  });
  it('falls back to the generic warning for anything else', () => {
    expect(warningText('SOMETHING_NEW')).toBe(en.portal.warnings.VALIDATION);
    expect(warningText('toString')).toBe(en.portal.warnings.VALIDATION);
  });
});
