import { describe, expect, it } from 'vitest';

import {
  closeMessage,
  embedUrl,
  heightMessage,
  isCloseMessage,
  isSlug,
  MAX_HEIGHT,
  MIN_HEIGHT,
  readHeight,
} from './protocol';

describe('widget protocol', () => {
  it('builds the framed booking URL', () => {
    expect(embedUrl('https://book.example.com', 'mikes-luxury')).toBe(
      'https://book.example.com/book/mikes-luxury?embed=1',
    );
  });

  it('accepts only booking-link names', () => {
    expect(isSlug('mikes-luxury')).toBe(true);
    for (const bad of ['', 'ab', 'Mikes', 'a--b', '-ab', 'ab-', '../admin', 'a b c', 'x'.repeat(41), null]) {
      expect(isSlug(bad)).toBe(false);
    }
  });

  it('round-trips a height and clamps it', () => {
    expect(readHeight(heightMessage(812.2))).toBe(813);
    expect(readHeight(heightMessage(10))).toBe(MIN_HEIGHT);
    expect(readHeight(heightMessage(1e9))).toBe(MAX_HEIGHT);
  });

  it('ignores anything that is not our height message', () => {
    for (const data of [
      null,
      'height',
      { type: 'height', height: 500 },
      { source: 'booking-widget', type: 'other', height: 500 },
      { source: 'booking-widget', type: 'height', height: '500' },
      { source: 'booking-widget', type: 'height', height: Number.NaN },
    ]) {
      expect(readHeight(data)).toBeNull();
    }
  });

  it('recognises only our close message', () => {
    expect(isCloseMessage(closeMessage())).toBe(true);
    expect(readHeight(closeMessage())).toBeNull();
    expect(isCloseMessage(heightMessage(400))).toBe(false);
    expect(isCloseMessage({ type: 'close' })).toBe(false);
    expect(isCloseMessage(null)).toBe(false);
  });
});
