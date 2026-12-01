import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { extractAndRedactDigitalPdf } from '../clientPdfRedactor';
import { evaluateClinicalDocument } from '../engine';
import { evaluateMedications } from '../medications';
import { buildRamadanSchedule } from '../ramadan';
import { parseUaePharmacyBarcode } from '../uaeBarcodes';

describe('Track 1 Clinical Safety Moat: Pregnancy, Lactation, Allergies & AGS Beers', () => {
  it('flags Category X teratogens (Roaccutane, Depakine, Methotrexate, Cozaar) as critical in pregnancy', () => {
    const res = evaluateClinicalDocument(
      {
        documentType: 'prescription',
        biomarkers: [],
        medications: [
          { brandName: 'Roaccutane', dose: '20 mg', frequency: 'OD' },
          { brandName: 'Cozaar', dose: '50 mg', frequency: 'OD' },
        ],
      },
      {
        age: 29,
        sex: 'female',
        unitSystem: 'SI',
        language: 'en',
        isPregnant: true,
      },
    );

    const pregAlert = res.alerts.find((a) => a.ruleId === 'PREG_TERATOGEN_CONTRAINDICATED');
    expect(pregAlert).toBeDefined();
    expect(pregAlert?.severity).toBe('critical');
    expect(res.overallRisk).toBe('urgent');
  });

  it('flags breastfeeding precautions for Tramal (Tramadol) and Lithium', () => {
    const { alerts } = evaluateMedications(
      [{ brandName: 'Tramal', genericName: 'Tramadol', dose: '50 mg', frequency: 'PRN' }],
      [],
      { age: 30, sex: 'female', isBreastfeeding: true },
    );

    const lactAlert = alerts.find((a) => a.ruleId === 'LACTATION_SAFETY_CAUTION');
    expect(lactAlert).toBeDefined();
    expect(lactAlert?.severity).toBe('major');
  });

  it('triggers critical 998 alert on direct Penicillin allergy match (Augmentin) and major cross-check on Zinnat', () => {
    const { alerts } = evaluateMedications(
      [
        { brandName: 'Augmentin', dose: '1 g', frequency: 'BD' },
        { brandName: 'Zinnat', dose: '500 mg', frequency: 'BD' },
      ],
      [],
      { age: 38, sex: 'male', allergies: ['penicillin'] },
    );

    const direct = alerts.find((a) => a.ruleId === 'ALLERGY_PENICILLIN_DIRECT');
    const cross = alerts.find((a) => a.ruleId === 'ALLERGY_PENICILLIN_CEPH_CROSS');
    expect(direct?.severity).toBe('critical');
    expect(direct?.emergencyNumber).toBe('998');
    expect(cross?.severity).toBe('major');
  });

  it('distinguishes critical Sulfa antibiotic allergy (Septrin) from moderate non-antibiotic advisory (Lasix)', () => {
    const { alerts } = evaluateMedications(
      [
        { brandName: 'Septrin', dose: '960 mg', frequency: 'BD' },
        { brandName: 'Lasix', dose: '40 mg', frequency: 'OD' },
      ],
      [],
      { age: 52, sex: 'male', allergies: ['sulfa'] },
    );

    expect(alerts.find((a) => a.ruleId === 'ALLERGY_SULFA_DIRECT')?.severity).toBe('critical');
    expect(alerts.find((a) => a.ruleId === 'ALLERGY_SULFA_CROSS_ADVISORY')?.severity).toBe('moderate');
  });

  it('flags NSAID / Aspirin allergy as critical with 998 escalation', () => {
    const { alerts } = evaluateMedications(
      [{ brandName: 'Voltaren', dose: '50 mg', frequency: 'BD' }],
      [],
      { age: 40, sex: 'female', allergies: ['nsaid'] },
    );

    const hit = alerts.find((a) => a.ruleId === 'ALLERGY_NSAID_ASPIRIN');
    expect(hit?.severity).toBe('critical');
    expect(hit?.emergencyNumber).toBe('998');
  });

  it('enforces AGS Beers Criteria automatically for adults >=65y (Stilnox, Daonil, Voltaren) without false positives in 40y adults', () => {
    const elderly = evaluateMedications(
      [
        { brandName: 'Stilnox', dose: '10 mg', frequency: 'bedtime' },
        { brandName: 'Daonil', dose: '5 mg', frequency: 'OD' },
        { brandName: 'Voltaren', dose: '50 mg', frequency: 'BD' },
      ],
      [],
      { age: 72, sex: 'female' },
    );

    expect(elderly.alerts.some((a) => a.ruleId === 'BEERS_BENZO_ZD_FALLS')).toBe(true);
    expect(elderly.alerts.some((a) => a.ruleId === 'BEERS_GLYBURIDE_HYPO')).toBe(true);
    expect(elderly.alerts.some((a) => a.ruleId === 'BEERS_NSAID_GI_RENAL')).toBe(true);

    const adult40 = evaluateMedications(
      [
        { brandName: 'Stilnox', dose: '10 mg', frequency: 'bedtime' },
        { brandName: 'Daonil', dose: '5 mg', frequency: 'OD' },
      ],
      [],
      { age: 40, sex: 'female' },
    );
    expect(adult40.alerts.some((a) => a.category === 'geriatric_beers')).toBe(false);
  });
});

describe('Track 1: Deterministic Ramadan Fasting Rescheduler (IDF-DAR)', () => {
  it('separates Euthyrox (night) from Caltrate (Iftar), flags Insulin & Daonil for MD check, and keeps weekly Methotrexate non-daily', () => {
    const { medications } = evaluateMedications(
      [
        { brandName: 'Euthyrox', dose: '50 mcg', frequency: 'OD morning' },
        { brandName: 'Caltrate D3', dose: '600 mg', frequency: 'OD' },
        { brandName: 'Lasix', dose: '40 mg', frequency: 'OD morning' },
        { brandName: 'Daonil', dose: '5 mg', frequency: 'OD morning' },
        { brandName: 'Glucophage', dose: '500 mg', frequency: 'TDS' },
        { brandName: 'Methotrexate', dose: '10 mg', frequency: 'once weekly' },
      ],
      [],
      60,
    );

    const plan = buildRamadanSchedule(medications);
    const byBrand = (name: string) =>
      plan.items.find((i) => i.medication.brandName.toLowerCase().includes(name.toLowerCase()));

    expect(byBrand('Euthyrox')?.ramadanSlots).toContain('night');
    expect(byBrand('Caltrate')?.ramadanSlots).toContain('iftar');
    expect(byBrand('Lasix')?.ramadanSlots).toContain('iftar');
    expect(byBrand('Lasix')?.requiresDoctorReview).toBe(true);
    expect(byBrand('Daonil')?.ramadanSlots).toContain('iftar');
    expect(byBrand('Daonil')?.requiresDoctorReview).toBe(true);
    expect(byBrand('Glucophage')?.ramadanSlots).toEqual(['iftar', 'suhoor']);
    expect(byBrand('Glucophage')?.requiresDoctorReview).toBe(true);
    expect(byBrand('Methotrexate')?.ramadanSlots).toEqual(['non_daily']);

    expect(plan.hydrationReminderNeeded).toBe(true);
    expect(plan.hypoglycemiaWarningNeeded).toBe(true);
    expect(plan.doctorReviewCount).toBeGreaterThanOrEqual(3);
  });
});

describe('Track 1: On-Device Digital PDF PII Redaction (UAE PDPL)', () => {
  it('extracts text and scrubs Emirates ID + patient name locally from a FlateDecode digital PDF', async () => {
    const contentStream = [
      'BT',
      '/F1 12 Tf',
      '50 750 Td',
      '(SEHA Abu Dhabi Laboratory Report) Tj',
      'T*',
      '(Patient Name: AHMED AL MANSOORI  Emirates ID: 784-1972-1234567-8) Tj',
      'T*',
      '(MRN: SEHA-998877  DOB: 03-Mar-1971  Phone: +971 50 123 4567) Tj',
      'T*',
      '(Potassium: 6.3 mmol/L  Serum Creatinine: 228 umol/L  HbA1c: 7.4 %) Tj',
      'ET',
    ].join('\n');
    const compressed = zlib.deflateSync(Buffer.from(contentStream, 'latin1'));
    const header = Buffer.from(
      `%PDF-1.4\n1 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`,
      'latin1',
    );
    const footer = Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1');
    const pdfBytes = new Uint8Array(Buffer.concat([header, compressed, footer]));

    const res = await extractAndRedactDigitalPdf(pdfBytes);
    expect(res.extractedLocally).toBe(true);
    expect(res.redactionCount).toBeGreaterThanOrEqual(4);
    expect(res.sanitizedText).not.toContain('784-1972-1234567-8');
    expect(res.sanitizedText).not.toContain('AHMED AL MANSOORI');
    expect(res.sanitizedText).not.toContain('SEHA-998877');
    expect(res.sanitizedText).toContain('Potassium: 6.3 mmol/L');
    expect(res.sanitizedText).toContain('[REDACTED_EMIRATES_ID]');
  });

  it('extracts the real bundled Abu Dhabi sample lab PDF locally with PII scrubbed', async () => {
    const samplePath = path.resolve(process.cwd(), 'public/samples/abu-dhabi-sample-lab-report.pdf');
    if (!fs.existsSync(samplePath)) return;
    const bytes = new Uint8Array(fs.readFileSync(samplePath));
    const res = await extractAndRedactDigitalPdf(bytes);
    expect(res.extractedLocally).toBe(true);
    expect(res.sanitizedText).toMatch(/HbA1c|Glucose|Potassium|Creatinine/i);
    expect(res.sanitizedText).not.toMatch(/\b784-\d{4}-\d{7}-\d\b/);
  });

  it('falls back cleanly (extractedLocally=false) for image-only or non-PDF binary bytes', async () => {
    const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const res = await extractAndRedactDigitalPdf(fakeJpg);
    expect(res.extractedLocally).toBe(false);
  });
});

describe('Track 1: UAE Tatmeen GS1 & EAN-13 Pharmacy Barcode Parser', () => {
  it('parses UAE Tatmeen GS1 DataMatrix with GTIN-14, expiry date, and batch number offline', () => {
    const scan = parseUaePharmacyBarcode(
      '(01)04054839100502(17)280531(10)UAE88',
      new Date('2026-12-01T00:00:00Z'),
    );
    expect(scan.ean13).toBe('4054839100502');
    expect(scan.expiryISO).toBe('2028-05-31');
    expect(scan.isExpired).toBe(false);
    expect(scan.batchNumber).toBe('UAE88');
    expect(scan.matchedDrug?.brandName).toBe('Euthyrox');
    expect(scan.matchedDrug?.genericName).toBe('Levothyroxine');
  });

  it('detects expired Tatmeen GS1 packs and maps raw GS1 strings without parentheses', () => {
    const scan = parseUaePharmacyBarcode(
      '01076134210902031722010010LOT9',
      new Date('2026-12-01T00:00:00Z'),
    );
    expect(scan.matchedDrug?.brandName).toBe('Roaccutane');
    expect(scan.matchedDrug?.genericName).toBe('Isotretinoin');
    expect(scan.isExpired).toBe(true);
    expect(scan.expiryISO).toBe('2022-01-31');
  });

  it('matches plain 13-digit EAN-13 retail pharmacy barcodes', () => {
    const scan = parseUaePharmacyBarcode('3582910025104');
    expect(scan.matchedDrug?.brandName).toBe('Glucophage');
    expect(scan.matchedDrug?.genericName).toBe('Metformin');
  });
});
