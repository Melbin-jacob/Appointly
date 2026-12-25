import { signUpSchema } from '@appointly/shared';
import { en, getCopy } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { I18nManager } from 'react-native';

import { accountLocale, applyLocale, initialLocale, localized } from './i18n';

describe('mobile language (D-19)', () => {
  it('prefers the saved choice, then the device language, then English', () => {
    expect(initialLocale('ar', 'fr-CA')).toBe('ar');
    expect(initialLocale(null, 'fr-CA')).toBe('fr');
    expect(initialLocale('xx', 'zh-Hans-CN')).toBe('zh');
    expect(initialLocale(null, 'de-DE')).toBe('en');
    expect(initialLocale(null, null)).toBe('en');
  });

  it('adopts the account language at sign-in, or saves this device’s on an account without one', () => {
    expect(accountLocale({ locale: 'pl' }, 'en')).toEqual({ use: 'pl' });
    expect(accountLocale({ locale: 'klingon' }, 'es')).toEqual({ save: 'es' });
    expect(accountLocale(undefined, 'ta')).toEqual({ save: 'ta' });
  });

  it('turns on right-to-left for Arabic and says a restart is needed to see it', () => {
    const force = jest.spyOn(I18nManager, 'forceRTL');
    expect(applyLocale('ar').restartForDirection).toBe(!I18nManager.isRTL);
    expect(force).toHaveBeenLastCalledWith(true);
    applyLocale('en');
    expect(force).toHaveBeenLastCalledWith(false);
  });

  it('shows the shared schemas’ messages in the active language', async () => {
    const fr = getCopy('fr');
    applyLocale('fr');
    const resolver = localized(zodResolver(signUpSchema), fr);
    const { errors } = await resolver({ email: 'a@b.co', password: 'short' }, undefined, {
      fields: {},
      shouldUseNativeValidation: false,
    });
    expect(errors.password?.message).toBe(fr.validation.minPassword);
    expect(fr.validation.minPassword).not.toBe(en.validation.minPassword);
    applyLocale('en');
  });
});
