import { describe, expect, it } from 'vitest';

import { toCsv } from './csv';

describe('toCsv', () => {
  it('quotes separators, quotes and newlines', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x,y', 'say "hi"'],
          ['line\nbreak', null],
        ],
      ),
    ).toBe('\uFEFFa,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",\r\n');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(toCsv(['n'], [['=HYPERLINK("x")'], ['+1'], ['-2'], ['@SUM(A1)'], [-2]])).toBe(
      '\uFEFFn\r\n"\'=HYPERLINK(""x"")"\r\n\'+1\r\n\'-2\r\n\'@SUM(A1)\r\n-2\r\n',
    );
  });

  it('keeps numbers and booleans plain', () => {
    expect(toCsv(['a', 'b'], [[3, true]])).toBe('\uFEFFa,b\r\n3,true\r\n');
  });
});
