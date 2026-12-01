import { describe, expect, it } from 'vitest';
import { csvRecords, parseCsv, toCsv } from '../src/csv';

const BYTE_ORDER_MARK = String.fromCodePoint(0xfeff);

describe('parseCsv', () => {
  it('reads quoted commas, quotes and line breaks, and either line ending', () => {
    expect(parseCsv('a,"b, c"\r\n"say ""hi""","two\nlines"\n')).toEqual([
      ['a', 'b, c'],
      ['say "hi"', 'two\nlines'],
    ]);
  });

  it('keeps empty fields, drops blank lines, and reads a last line without an ending', () => {
    expect(parseCsv('a,,c\n\n,\nlast')).toEqual([['a', '', 'c'], ['last']]);
    expect(parseCsv('')).toEqual([]);
  });

  it('takes a quote inside an unquoted field as it is', () => {
    expect(parseCsv('5" pipe,x')).toEqual([['5" pipe', 'x']]);
  });
});

describe('csvRecords', () => {
  it('names the fields by the header, trimmed and in lower case, with nothing for a short line', () => {
    expect(csvRecords(BYTE_ORDER_MARK + ' SKU , Name\nA1, Tea \nB2')).toEqual([
      { sku: 'A1', name: 'Tea' },
      { sku: 'B2', name: '' },
    ]);
    expect(csvRecords('')).toEqual([]);
  });
});

describe('toCsv', () => {
  it('writes what it reads back, in the headers’ order', () => {
    const rows = [{ name: 'say "hi", twice', qty: 2, live: true, other: 'left out', gone: null }];
    const csv = toCsv(['qty', 'name', 'live', 'gone'], rows);
    expect(csv).toBe('qty,name,live,gone\r\n2,"say ""hi"", twice",true,');
    expect(csvRecords(csv)).toEqual([{ qty: '2', name: 'say "hi", twice', live: 'true', gone: '' }]);
  });
});
