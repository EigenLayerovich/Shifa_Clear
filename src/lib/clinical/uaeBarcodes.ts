import { UAE_DRUG_REGISTRY } from './drugRegistry';

export interface UaeBarcodeEntry {
  /** Normalized 13-digit EAN-13 (also matched when zero-padded to 14-digit GS1 GTIN-14) */
  ean13: string;
  brandName: string;
  genericName: string;
  strength: string;
  manufacturer: string;
}

export interface ParsedGs1Scan {
  raw: string;
  gtin14?: string;
  ean13?: string;
  expiryISO?: string;
  isExpired?: boolean;
  batchNumber?: string;
  matchedDrug?: {
    brandName: string;
    genericName: string;
    drugClass: string;
    strength: string;
    manufacturer: string;
  };
}

/**
 * Representative UAE / GCC Retail Pharmacy Barcode Catalog (EAN-13 & Tatmeen GS1 GTIN-14).
 * Covers flagship high-alert & everyday medications dispensed across Abu Dhabi & Dubai pharmacies
 * (Julphar, Neopharma, GSK, Merck, Sanofi, Novartis, AstraZeneca, Pfizer, Haleon).
 */
export const UAE_BARCODE_CATALOG: UaeBarcodeEntry[] = [
  { ean13: '6291100080115', brandName: 'Adol (Panadol)', genericName: 'Paracetamol (Acetaminophen)', strength: '500 mg', manufacturer: 'Julphar UAE' },
  { ean13: '5054563042156', brandName: 'Panadol Advance', genericName: 'Paracetamol (Acetaminophen)', strength: '500 mg', manufacturer: 'Haleon' },
  { ean13: '5000456012348', brandName: 'Augmentin', genericName: 'Amoxicillin / Clavulanate', strength: '1 g', manufacturer: 'GSK' },
  { ean13: '4054839100502', brandName: 'Euthyrox', genericName: 'Levothyroxine', strength: '50 mcg', manufacturer: 'Merck' },
  { ean13: '4054839101004', brandName: 'Euthyrox', genericName: 'Levothyroxine', strength: '100 mcg', manufacturer: 'Merck' },
  { ean13: '3582910025104', brandName: 'Glucophage', genericName: 'Metformin', strength: '1000 mg', manufacturer: 'Merck' },
  { ean13: '3582910025050', brandName: 'Glucophage', genericName: 'Metformin', strength: '500 mg', manufacturer: 'Merck' },
  { ean13: '5017007011224', brandName: 'Cozaar', genericName: 'Losartan', strength: '50 mg', manufacturer: 'Organon / MSD' },
  { ean13: '3582910040404', brandName: 'Lasix', genericName: 'Furosemide', strength: '40 mg', manufacturer: 'Sanofi' },
  { ean13: '7613421005016', brandName: 'Voltaren', genericName: 'Diclofenac', strength: '50 mg', manufacturer: 'Novartis' },
  { ean13: '5415062310205', brandName: 'Lipitor', genericName: 'Atorvastatin', strength: '20 mg', manufacturer: 'Viatris / Pfizer' },
  { ean13: '7321839400403', brandName: 'Nexium', genericName: 'Esomeprazole', strength: '40 mg', manufacturer: 'AstraZeneca' },
  { ean13: '3582910075017', brandName: 'Plavix', genericName: 'Clopidogrel', strength: '75 mg', manufacturer: 'Sanofi' },
  { ean13: '5054563096005', brandName: 'Caltrate D3', genericName: 'Calcium + Vitamin D3', strength: '600 mg', manufacturer: 'Haleon' },
  { ean13: '4054839200059', brandName: 'Concor', genericName: 'Bisoprolol', strength: '5 mg', manufacturer: 'Merck' },
  { ean13: '7321839500103', brandName: 'Crestor', genericName: 'Rosuvastatin', strength: '10 mg', manufacturer: 'AstraZeneca' },
  { ean13: '6291103450201', brandName: 'Brufen', genericName: 'Ibuprofen', strength: '400 mg', manufacturer: 'Abbott / Neopharma' },
  { ean13: '7613421080129', brandName: 'Co-Diovan', genericName: 'Valsartan / Hydrochlorothiazide', strength: '160/12.5 mg', manufacturer: 'Novartis' },
  { ean13: '5011512000607', brandName: 'Imdur', genericName: 'Isosorbide Mononitrate', strength: '60 mg', manufacturer: 'AstraZeneca' },
  { ean13: '5014602002014', brandName: 'Cialis', genericName: 'Tadalafil', strength: '20 mg', manufacturer: 'Eli Lilly' },
  { ean13: '8004283105008', brandName: 'Klacid', genericName: 'Clarithromycin', strength: '500 mg', manufacturer: 'Abbott' },
  { ean13: '7613421090203', brandName: 'Roaccutane', genericName: 'Isotretinoin', strength: '20 mg', manufacturer: 'Roche' },
  { ean13: '3582910060501', brandName: 'Depakine Chrono', genericName: 'Sodium Valproate (Valproic Acid)', strength: '500 mg', manufacturer: 'Sanofi' },
  { ean13: '5017007040026', brandName: 'Methotrexate', genericName: 'Methotrexate', strength: '2.5 mg', manufacturer: 'Pfizer / Ebewe' },
  { ean13: '5017007080053', brandName: 'Daonil', genericName: 'Glibenclamide (Glyburide)', strength: '5 mg', manufacturer: 'Sanofi' },
  { ean13: '3582910090010', brandName: 'Stilnox', genericName: 'Zolpidem', strength: '10 mg', manufacturer: 'Sanofi' },
];

/**
 * Parses a UAE Tatmeen / MOHAP GS1-DataMatrix payload (AI 01 GTIN-14, AI 17 YYMMDD expiry,
 * AI 10 batch) OR standard 13-digit EAN-13 retail barcode and resolves it offline (<1ms)
 * against ShifaClear's UAE drug formulary.
 */
export function parseUaePharmacyBarcode(rawInput: string, now: Date = new Date()): ParsedGs1Scan {
  const cleaned = rawInput.trim().replace(/^\][dC][21]/, ''); // Strip Symbology Identifier (]d2 / ]C1)
  if (!cleaned) return { raw: rawInput };

  let gtin14: string | undefined;
  let ean13: string | undefined;
  let expiryISO: string | undefined;
  let isExpired: boolean | undefined;
  let batchNumber: string | undefined;

  // 1. GS1 Human-Readable or Raw Element String: (01)06291100080115(17)270531(10)LOT123
  const gs1Parenthesized = cleaned.match(/\(01\)\s*(\d{14})/);
  const gs1Raw = cleaned.match(/^01(\d{14})(.*)$/);

  if (gs1Parenthesized) {
    gtin14 = gs1Parenthesized[1];
    ean13 = gtin14.startsWith('0') ? gtin14.slice(1) : gtin14.slice(-13);
    const expMatch = cleaned.match(/\(17\)\s*(\d{6})/);
    if (expMatch) {
      const parsed = parseGs1Expiry(expMatch[1], now);
      expiryISO = parsed.expiryISO;
      isExpired = parsed.isExpired;
    }
    const batchMatch = cleaned.match(/\(10\)\s*([A-Za-z0-9-]{1,20})/);
    if (batchMatch) batchNumber = batchMatch[1];
  } else if (gs1Raw) {
    gtin14 = gs1Raw[1];
    ean13 = gtin14.startsWith('0') ? gtin14.slice(1) : gtin14.slice(-13);
    const tail = gs1Raw[2];
    const expMatch = tail.match(/(?:^|\x1d)17(\d{6})/);
    if (expMatch) {
      const parsed = parseGs1Expiry(expMatch[1], now);
      expiryISO = parsed.expiryISO;
      isExpired = parsed.isExpired;
    }
    const batchMatch = tail.match(/(?:^|\x1d|17\d{6})10([A-Za-z0-9-]{1,20}?)(?:\x1d|21|$)/);
    if (batchMatch) batchNumber = batchMatch[1];
  } else {
    // 2. Plain digits (EAN-13 or GTIN-14)
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (digitsOnly.length === 14) {
      gtin14 = digitsOnly;
      ean13 = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly.slice(-13);
    } else if (digitsOnly.length === 13) {
      ean13 = digitsOnly;
      gtin14 = `0${digitsOnly}`;
    } else if (digitsOnly.length === 12) {
      ean13 = `0${digitsOnly}`;
      gtin14 = `00${digitsOnly}`;
    }
  }

  let matchedDrug: ParsedGs1Scan['matchedDrug'];
  if (ean13) {
    const entry = UAE_BARCODE_CATALOG.find((b) => b.ean13 === ean13);
    if (entry) {
      const reg = UAE_DRUG_REGISTRY.find(
        (d) => d.genericName.toLowerCase() === entry.genericName.toLowerCase(),
      );
      matchedDrug = {
        brandName: entry.brandName,
        genericName: entry.genericName,
        drugClass: reg?.drugClass || 'other',
        strength: entry.strength,
        manufacturer: entry.manufacturer,
      };
    }
  }

  return {
    raw: rawInput,
    gtin14,
    ean13,
    expiryISO,
    isExpired,
    batchNumber,
    matchedDrug,
  };
}

function parseGs1Expiry(yymmdd: string, now: Date): { expiryISO?: string; isExpired?: boolean } {
  const yy = Number(yymmdd.slice(0, 2));
  const mm = Number(yymmdd.slice(2, 4));
  const dd = Number(yymmdd.slice(4, 6));
  if (mm < 1 || mm > 12 || dd > 31) return {};
  const year = 2000 + yy;
  // GS1 standard: day "00" means the last day of that month
  const effectiveDay = dd === 0 ? new Date(year, mm, 0).getDate() : dd;
  const expDate = new Date(Date.UTC(year, mm - 1, effectiveDay, 23, 59, 59));
  const expiryISO = `${year}-${String(mm).padStart(2, '0')}-${String(effectiveDay).padStart(2, '0')}`;
  return {
    expiryISO,
    isExpired: expDate.getTime() < now.getTime(),
  };
}
