import { describe, expect, it } from 'vitest';
import { BUSINESS_CSV_TEMPLATE, parseBusinessCsv } from '../src/shared/csv';
import { readFileSync } from 'node:fs';

describe('manual business CSV parser', () => {
  it('provides a downloadable blank template with the exact supported CRM columns', () => {
    expect(BUSINESS_CSV_TEMPLATE).toBe('name,industry,city,website_url,country_code,business_email,business_phone,source_url\\r\\n');
    const filledTemplate = BUSINESS_CSV_TEMPLATE + 'Karachi Cafe,Restaurant,Karachi,https://cafe.example.test,PK,hello@cafe.example.test,+922112345678,https://cafe.example.test/contact\\r\\n';
    const parsed = parseBusinessCsv(filledTemplate);
    expect(parsed.totalRows).toBe(1);
    expect(parsed.rows[0]).toMatchObject({
      name:'Karachi Cafe',
      industry:'Restaurant',
      city:'Karachi',
      country_code:'PK',
      source_url:'https://cafe.example.test/contact',
    });
  });

  it('exposes the template download in the manual intake UI with a permission warning', () => {
    const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('download="brandwala-business-import-template.csv"');
    expect(app).toContain('The source_url column stores a reference for later Owner review; it does not grant contact permission.');
  });
  it('supports quoted commas, escaped quotes, BOM and CRLF', () => {
    const csv = '\uFEFFname,industry,city,website_url,business_email\r\n"Harbour, House","Cafe","Karachi",https://harbour.example,"hello@example.com"\r\n"Quote ""Room""","Restaurant","Lahore",https://quote.example,';
    const parsed = parseBusinessCsv(csv);
    expect(parsed.totalRows).toBe(2);
    expect(parsed.rows[0].name).toBe('Harbour, House');
    expect(parsed.rows[1].name).toBe('Quote "Room"');
    expect(parsed.rows[0].business_email).toBe('hello@example.com');
  });

  it('maps supported aliases and leaves omitted optional columns empty', () => {
    const parsed = parseBusinessCsv('company,category,town,phone\nCafe One,Cafe,Karachi,+923001234567');
    expect(parsed.rows[0]).toMatchObject({
      name:'Cafe One',industry:'Cafe',city:'Karachi',
      business_phone:'+923001234567',website_url:'',source_url:'',
    });
  });

  it('rejects missing required headers and malformed quotes', () => {
    expect(() => parseBusinessCsv('name,city\nCafe One,Karachi')).toThrow('CSV_REQUIRED_HEADERS_MISSING');
    expect(() => parseBusinessCsv('name,industry\n"Unclosed,Cafe')).toThrow('CSV_UNCLOSED_QUOTE');
    expect(() => parseBusinessCsv('name,industry\nCafe "One,Cafe')).toThrow('CSV_INVALID_QUOTE');
  });

  it('rejects characters after a closing quoted field', () => {
    expect(() => parseBusinessCsv('name,industry\n"Cafe One"x,Restaurant')).toThrow('CSV_INVALID_QUOTE');
    expect(() => parseBusinessCsv('name,industry\n"Cafe One" x,Restaurant')).toThrow('CSV_INVALID_QUOTE');
  });

  it('accepts a quoted field followed directly by a delimiter or CRLF record ending', () => {
    expect(parseBusinessCsv('name,industry\n"Cafe One",Restaurant').rows[0].name).toBe('Cafe One');
    expect(parseBusinessCsv('name,industry\r\n"Cafe One",Restaurant').rows[0].name).toBe('Cafe One');
  });

  it('rejects files above the size and row limits', () => {
    expect(() => parseBusinessCsv('name,industry\n' + 'x'.repeat(65_536))).toThrow('CSV_FILE_TOO_LARGE');
    const rows = Array.from({length:16},(_,i)=>'Cafe '+i+',Restaurant').join('\n');
    expect(() => parseBusinessCsv('name,industry\n' + rows)).toThrow('CSV_TOO_MANY_ROWS');
  });

  it('rejects duplicate recognized headers and rows with silently discarded extra columns', () => {
    expect(() => parseBusinessCsv('name,Name,industry\nCafe One,Cafe Two,Restaurant')).toThrow('CSV_DUPLICATE_HEADER');
    expect(() => parseBusinessCsv('name,industry\nCafe One,Restaurant,unexpected-value')).toThrow('CSV_ROW_HAS_EXTRA_COLUMNS');
  });

  it('keeps incomplete non-empty rows for server-side validation', () => {
    const parsed = parseBusinessCsv('name,industry,city\nCafe One,Restaurant,Karachi\n,Restaurant,Lahore');
    expect(parsed.totalRows).toBe(2);
    expect(parsed.rows[1].name).toBe('');
    expect(parsed.rows[1].industry).toBe('Restaurant');
  });
});
