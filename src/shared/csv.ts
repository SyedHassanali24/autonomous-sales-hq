export const MAX_CSV_BYTES = 65_536;
export const MAX_CSV_ROWS = 15;

/** Blank header-only template for owner-supervised manual CRM imports. */
export const BUSINESS_CSV_TEMPLATE = 'name,industry,city,website_url,country_code,business_email,business_phone,source_url\\r\\n';

export type CsvBusinessRow = {
  name: string;
  industry: string;
  city: string;
  website_url: string;
  country_code: string;
  business_email: string;
  business_phone: string;
  source_url: string;
};

export type ParsedBusinessCsv = {
  rows: CsvBusinessRow[];
  totalRows: number;
};

function parseRecords(input: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = '';
  let quoted = false;
  let quoteClosed = false;

  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoteClosed) {
      if (char === ',') {
        record.push(cell);
        cell = '';
        quoteClosed = false;
      } else if (char === '\n' || (char === '\r' && input[index + 1] === '\n')) {
        record.push(cell);
        if (record.some(value => value.trim() !== '')) records.push(record);
        record = [];
        cell = '';
        quoteClosed = false;
        if (char === '\r') index++;
      } else {
        throw new Error('CSV_INVALID_QUOTE');
      }
      continue;
    }
    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          cell += '"';
          index++;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === '"' ) {
      throw new Error('CSV_INVALID_QUOTE');
    } else if (char === ',') {
      record.push(cell);
      cell = '';
    } else if (char === '\n') {
      record.push(cell.replace(/\r$/, ''));
      if (record.some(value => value.trim() !== '')) records.push(record);
      record = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  if (quoted) throw new Error('CSV_UNCLOSED_QUOTE');
  record.push(cell.replace(/\r$/, ''));
  if (record.some(value => value.trim() !== '')) records.push(record);
  return records;
}

function normalizedHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function parseBusinessCsv(input: string): ParsedBusinessCsv {
  if (typeof input !== 'string' || input.length === 0) throw new Error('CSV_EMPTY');
  if (input.length > MAX_CSV_BYTES) throw new Error('CSV_FILE_TOO_LARGE');

  const records = parseRecords(input.replace(/^\uFEFF/, ''));
  if (records.length < 2) throw new Error('CSV_HEADER_AND_DATA_REQUIRED');

  const headers = records[0].map(normalizedHeader);
  const aliases: Record<keyof CsvBusinessRow, string[]> = {
    name: ['name','businessname','company','companyname'],
    industry: ['industry','category','businesstype'],
    city: ['city','town'],
    website_url: ['websiteurl','website','url','domain'],
    country_code: ['countrycode'],
    business_email: ['businessemail','email','contactemail'],
    business_phone: ['businessphone','phone','telephone','contactphone'],
    source_url: ['sourceurl','sourcelink','source'],
  };
  const indexes = {} as Record<keyof CsvBusinessRow, number>;
  for (const [key, candidates] of Object.entries(aliases) as [keyof CsvBusinessRow, string[]][]) {
    const matches = headers.flatMap((header, index) => candidates.includes(header) ? [index] : []);
    if (matches.length > 1) throw new Error('CSV_DUPLICATE_HEADER');
    indexes[key] = matches[0] ?? -1;
  }
  if (indexes.name < 0 || indexes.industry < 0) throw new Error('CSV_REQUIRED_HEADERS_MISSING');

  const dataRecords = records.slice(1);
  if (dataRecords.length > MAX_CSV_ROWS) throw new Error('CSV_TOO_MANY_ROWS');
  if (dataRecords.some(record => record.length > headers.length)) throw new Error('CSV_ROW_HAS_EXTRA_COLUMNS');

  const rows = dataRecords.map(record => {
    const value = (key: keyof CsvBusinessRow): string => {
      const column = indexes[key];
      return column < 0 ? '' : (record[column] || '').trim();
    };
    return {
      name:value('name'),
      industry:value('industry'),
      city:value('city'),
      website_url:value('website_url'),
      country_code:value('country_code'),
      business_email:value('business_email'),
      business_phone:value('business_phone'),
      source_url:value('source_url'),
    };
  });
  return { rows, totalRows: rows.length };
}
