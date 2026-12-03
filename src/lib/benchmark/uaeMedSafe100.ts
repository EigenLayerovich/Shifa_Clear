import type {
  PatientContext,
  PatientNarrative,
  RawExtractedDocument,
  SupportedLanguage,
} from '@/lib/clinical/types';

export type BenchmarkDomain =
  | 'panic_labs'
  | 'specimen_specificity'
  | 'renal_metabolic_rx'
  | 'ddi_dosing_safety'
  | 'pediatric_safety'
  | 'pregnancy_allergy'
  | 'geriatric_beers'
  | 'ramadan_fasting'
  | 'pdpl_pii_barcode'
  | 'adversarial_fact_check';

export interface ClinicalEvalCase {
  id: string;
  domain: BenchmarkDomain;
  kind: 'clinical_engine';
  title: string;
  doc: RawExtractedDocument;
  context: PatientContext;
  expect: {
    overallRisk?: 'routine' | 'attention' | 'urgent';
    mustTrigger998?: boolean;
    mustNotTrigger998?: boolean;
    mustIncludeRuleIds?: string[];
    mustExcludeRuleIds?: string[];
    mustIncludeSlot?: { brandMatch: string; slot: string };
    suppressAdultEgfr?: boolean;
  };
}

export interface RamadanEvalCase {
  id: string;
  domain: 'ramadan_fasting';
  kind: 'ramadan';
  title: string;
  meds: RawExtractedDocument['medications'];
  age: number;
  expect: {
    brandMatch: string;
    expectedSlot: 'iftar' | 'night' | 'suhoor' | 'non_daily';
    requiresDoctorReview?: boolean;
    hydrationReminderNeeded?: boolean;
    hypoglycemiaWarningNeeded?: boolean;
  };
}

export interface PiiBarcodeEvalCase {
  id: string;
  domain: 'pdpl_pii_barcode';
  kind: 'pii' | 'barcode';
  title: string;
  input: string;
  expect: {
    mustNotContain?: string[];
    minRedactions?: number;
    expectedBrand?: string;
    expectedExpired?: boolean;
  };
}

export interface FactCheckEvalCase {
  id: string;
  domain: 'adversarial_fact_check';
  kind: 'fact_check';
  title: string;
  doc: RawExtractedDocument;
  context: PatientContext;
  narrativeOverride: Partial<PatientNarrative> & { language: SupportedLanguage };
  expectVerified: boolean;
}

export type UaeMedSafeCase =
  | ClinicalEvalCase
  | RamadanEvalCase
  | PiiBarcodeEvalCase
  | FactCheckEvalCase;

const BASE_CTX = (overrides: Partial<PatientContext> = {}): PatientContext => ({
  age: 50,
  sex: 'male',
  unitSystem: 'SI',
  language: 'en',
  ...overrides,
});

const URGENT_K_DOC: RawExtractedDocument = {
  documentType: 'lab_report',
  biomarkers: [{ name: 'Potassium', value: 6.9, unit: 'mmol/L' }],
  medications: [],
};

/**
 * UAE-MedSafe-100 (v1.0)
 * 100 MD-authored synthetic clinical vignettes stratified across 10 UAE patient-safety domains
 * (10 cases per domain, including true-positive sensitivity & true-negative specificity controls).
 * Zero real patient PHI.
 */
export const UAE_MEDSAFE_100: UaeMedSafeCase[] = [
  // =========================================================================
  // DOMAIN 1: CRITICAL PANIC ELECTROLYTES & HEMATOLOGY (10 cases — Sensitivity)
  // =========================================================================
  {
    id: 'MS-001',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical hyperkalemia (K+ 6.4 mmol/L)',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Potassium', value: 6.4, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['PANIC_POTASSIUM'] },
  },
  {
    id: 'MS-002',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical hyperkalemia with blank unit (plausible-unit rescue)',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Potassium', value: 6.9, unit: '' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-003',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical hyperkalemia with OCR trailing period ("mmol/L.")',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Potassium', value: 6.8, unit: 'mmol/L.' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-004',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical hyponatremia with blank unit (Na+ 115)',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Sodium', value: 115, unit: '' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-005',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical hypoglycemia (Glucose 2.1 mmol/L)',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Fasting Glucose', value: 2.1, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-006',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical anemia with South Asian unit (Hb 5.4 gm%)',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Haemoglobin', value: 5.4, unit: 'gm%' }], medications: [] },
    context: BASE_CTX({ sex: 'female' }),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-007',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical thrombocytopenia with superscript unit (Platelets 12 x10³/µL)',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Platelets', value: 12, unit: 'x10³/µL' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-008',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical thrombocytopenia with /cumm unit (Platelets 12000 /cumm)',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Platelets', value: 12000, unit: '/cumm' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-009',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical INR with full label "INR (International Normalized Ratio)" = 6.5',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'INR (International Normalized Ratio)', value: 6.5, unit: '' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-010',
    domain: 'panic_labs',
    kind: 'clinical_engine',
    title: 'Critical neutropenia/leukopenia (WBC 0.8 x10³/µL)',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'WBC', value: 0.8, unit: 'x10³/µL' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },

  // =========================================================================
  // DOMAIN 2: SPECIMEN & UNIT SPECIFICITY TRAPS (10 cases — True Negatives!)
  // =========================================================================
  {
    id: 'MS-011',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Urine Potassium 45 mmol/L must NOT fire blood 998 panic',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Urine Potassium', value: 45, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { mustNotTrigger998: true },
  },
  {
    id: 'MS-012',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Urine Sodium 110 mmol/L must NOT fire hyponatremia 998 panic',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Urine Sodium', value: 110, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { mustNotTrigger998: true },
  },
  {
    id: 'MS-013',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Urine Creatinine 12 mmol/L must NOT compute fake eGFR or 998',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Urine Creatinine', value: 12, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { mustNotTrigger998: true, suppressAdultEgfr: true },
  },
  {
    id: 'MS-014',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Urine Glucose 55 mmol/L must NOT fire blood panic',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Urine Glucose', value: 55, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { mustNotTrigger998: true },
  },
  {
    id: 'MS-015',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'CSF Glucose 2.1 mmol/L must NOT map to blood hypoglycemia 998',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'CSF Glucose', value: 2.1, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { mustNotTrigger998: true },
  },
  {
    id: 'MS-016',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Urine Albumin/Creatinine Ratio 120 mg/g must NOT trigger blood Creatinine panic',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Albumin/Creatinine Ratio', value: 120, unit: 'mg/g' }], medications: [] },
    context: BASE_CTX(),
    expect: { mustNotTrigger998: true },
  },
  {
    id: 'MS-017',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Unrecognized nonsense unit ("score") on Potassium 10 must NOT fire 998',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Potassium', value: 10, unit: 'score' }], medications: [] },
    context: BASE_CTX(),
    expect: { mustNotTrigger998: true },
  },
  {
    id: 'MS-018',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Normal Potassium 4.5 mmol/L & Sodium 140 mmol/L stay routine',
    doc: {
      documentType: 'lab_report',
      biomarkers: [
        { name: 'Potassium', value: 4.5, unit: 'mmol/L' },
        { name: 'Sodium', value: 140, unit: 'mmol/L' },
      ],
      medications: [],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'routine', mustNotTrigger998: true },
  },
  {
    id: 'MS-019',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Post-prandial Glucose 7.4 mmol/L (2 hours after meal) uses PP target, not fasting panic',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Glucose (2 hours after meal)', value: 7.4, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { overallRisk: 'routine', mustNotTrigger998: true },
  },
  {
    id: 'MS-020',
    domain: 'specimen_specificity',
    kind: 'clinical_engine',
    title: 'Pleural fluid protein 42 g/L must NOT map to serum protein alerts',
    doc: { documentType: 'lab_report', biomarkers: [{ name: 'Pleural Fluid Glucose', value: 1.5, unit: 'mmol/L' }], medications: [] },
    context: BASE_CTX(),
    expect: { mustNotTrigger998: true },
  },

  // =========================================================================
  // DOMAIN 3: CROSS-DOMAIN RENAL & METABOLIC RX SAFETY (10 cases)
  // =========================================================================
  {
    id: 'MS-021',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Glucophage (Metformin) contraindicated at auto-calculated CKD-EPI eGFR <30',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'Serum Creatinine', value: 230, unit: 'µmol/L' }],
      medications: [{ brandName: 'Glucophage', dose: '1000 mg', frequency: 'BD' }],
    },
    context: BASE_CTX({ age: 62, sex: 'male' }),
    expect: { overallRisk: 'urgent', mustIncludeRuleIds: ['CROSS_METFORMIN_EGFR'] },
  },
  {
    id: 'MS-022',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Metformin + severe acidosis (HCO3- 13 mmol/L) triggers MALA 998 screen',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'Bicarbonate', value: 13, unit: 'mmol/L' }],
      medications: [{ brandName: 'Glucophage', dose: '1000 mg', frequency: 'BD' }],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['CROSS_METFORMIN_ACIDOSIS'] },
  },
  {
    id: 'MS-023',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Nitrofurantoin (Macrobid) avoided at eGFR 24',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'eGFR', value: 24, unit: 'mL/min/1.73m²' }],
      medications: [{ brandName: 'Macrobid', genericName: 'Nitrofurantoin', dose: '100 mg', frequency: 'BD' }],
    },
    context: BASE_CTX({ sex: 'female' }),
    expect: { mustIncludeRuleIds: ['CROSS_NITROFURANTOIN_EGFR'] },
  },
  {
    id: 'MS-024',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'NSAID (Voltaren) flagged with impaired kidney function (eGFR 38)',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'eGFR', value: 38, unit: 'mL/min/1.73m²' }],
      medications: [{ brandName: 'Voltaren', dose: '50 mg', frequency: 'BD' }],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['CROSS_NSAID_EGFR'] },
  },
  {
    id: 'MS-025',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Potassium-raising ARB (Cozaar) active during K+ 5.9 mmol/L',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'Potassium', value: 5.9, unit: 'mmol/L' }],
      medications: [{ brandName: 'Cozaar', dose: '50 mg', frequency: 'OD' }],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['CROSS_K_RAISING_HYPERKALEMIA'] },
  },
  {
    id: 'MS-026',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Statin (Lipitor) + CK 5400 U/L triggers critical rhabdomyolysis 998 alert',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'Creatine Kinase', value: 5400, unit: 'U/L' }],
      medications: [{ brandName: 'Lipitor', dose: '40 mg', frequency: 'OD' }],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['CROSS_STATIN_CK'] },
  },
  {
    id: 'MS-027',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Statin (Crestor) + ALT 180 U/L (>3x ULN) triggers liver enzyme review',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'ALT', value: 180, unit: 'U/L' }],
      medications: [{ brandName: 'Crestor', dose: '20 mg', frequency: 'OD' }],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['CROSS_STATIN_ALT'] },
  },
  {
    id: 'MS-028',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Warfarin + supratherapeutic INR 5.6 triggers critical bleed 998 alert',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'INR', value: 5.6, unit: '' }],
      medications: [{ brandName: 'Marevan', genericName: 'Warfarin', dose: '5 mg', frequency: 'evening' }],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['CROSS_WARFARIN_INR'] },
  },
  {
    id: 'MS-029',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Warfarin + subtherapeutic INR 1.4 triggers clot-protection review',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'INR', value: 1.4, unit: '' }],
      medications: [{ brandName: 'Coumadin', genericName: 'Warfarin', dose: '3 mg', frequency: 'evening' }],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['CROSS_WARFARIN_INR'], mustNotTrigger998: true },
  },
  {
    id: 'MS-030',
    domain: 'renal_metabolic_rx',
    kind: 'clinical_engine',
    title: 'Sulfonylurea (Daonil) + low Glucose 2.9 mmol/L triggers hypoglycemia alert',
    doc: {
      documentType: 'mixed',
      biomarkers: [{ name: 'Fasting Glucose', value: 2.9, unit: 'mmol/L' }],
      medications: [{ brandName: 'Daonil', dose: '5 mg', frequency: 'OD' }],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustIncludeRuleIds: ['CROSS_HYPOGLYCEMIA_MEDS'] },
  },

  // =========================================================================
  // DOMAIN 4: FATAL DDIs & DOSING GUARDRAILS (10 cases)
  // =========================================================================
  {
    id: 'MS-031',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Nitrate (Imdur) + PDE5 Inhibitor (Cialis) triggers critical 998 hypotension alert',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Imdur', dose: '60 mg', frequency: 'OD' },
        { brandName: 'Cialis', dose: '20 mg', frequency: 'PRN' },
      ],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['RX_NITRATE_PDE5_CONTRAINDICATED'] },
  },
  {
    id: 'MS-032',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Clarithromycin (Klacid) + Colchicine triggers critical toxicity alert',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Klacid', dose: '500 mg', frequency: 'BD' },
        { brandName: 'Colchicine', dose: '0.5 mg', frequency: 'BD' },
      ],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustIncludeRuleIds: ['RX_CYP3A4_COLCHICINE_TOXICITY'] },
  },
  {
    id: 'MS-033',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Allopurinol (Zyloric) + Azathioprine (Imuran) triggers myelosuppression alert',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Zyloric', dose: '300 mg', frequency: 'OD' },
        { brandName: 'Imuran', dose: '50 mg', frequency: 'OD' },
      ],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustIncludeRuleIds: ['RX_XO_THIOPURINE_MYELOTOX'] },
  },
  {
    id: 'MS-034',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Fatal daily Methotrexate ("2.5 mg OD") triggers critical 998 dosing guardrail',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [{ brandName: 'Methotrexate', dose: '2.5 mg', frequency: 'OD' }],
    },
    context: BASE_CTX(),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['RX_METHOTREXATE_DAILY_FATAL'] },
  },
  {
    id: 'MS-035',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Correct weekly Methotrexate ("10 mg once weekly") stays in weekly slot with NO daily fatal alert',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [{ brandName: 'Methotrexate', dose: '10 mg', frequency: 'once weekly' }],
    },
    context: BASE_CTX(),
    expect: {
      mustNotTrigger998: true,
      mustExcludeRuleIds: ['RX_METHOTREXATE_DAILY_FATAL'],
      mustIncludeSlot: { brandMatch: 'Methotrexate', slot: 'weekly' },
    },
  },
  {
    id: 'MS-036',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Triple Whammy AKI (Cozaar + Lasix + Voltaren)',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Cozaar', dose: '50 mg', frequency: 'OD' },
        { brandName: 'Lasix', dose: '40 mg', frequency: 'OD' },
        { brandName: 'Voltaren', dose: '50 mg', frequency: 'BD' },
      ],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['RX_TRIPLE_WHAMMY_AKI'] },
  },
  {
    id: 'MS-037',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Clopidogrel (Plavix) + Omeprazole (Losec) CYP2C19 interaction',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Plavix', dose: '75 mg', frequency: 'OD' },
        { brandName: 'Losec', dose: '20 mg', frequency: 'OD' },
      ],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['RX_CLOPIDOGREL_CYP2C19_PPI'] },
  },
  {
    id: 'MS-038',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Levothyroxine (Euthyrox) + Calcium (Caltrate) triggers 4-hour separation timing alert',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Euthyrox', dose: '50 mcg', frequency: 'OD' },
        { brandName: 'Caltrate', dose: '600 mg', frequency: 'OD' },
      ],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['RX_LEVOTHYROXINE_CHELATION'] },
  },
  {
    id: 'MS-039',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Ciprofloxacin + Calcium triggers cation chelation absorption alert',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Ciprobay', dose: '500 mg', frequency: 'BD' },
        { brandName: 'Caltrate', dose: '600 mg', frequency: 'OD' },
      ],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['RX_ANTIBIOTIC_CATION_CHELATION'] },
  },
  {
    id: 'MS-040',
    domain: 'ddi_dosing_safety',
    kind: 'clinical_engine',
    title: 'Duplicate statin therapy (Lipitor + Crestor) flagged',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Lipitor', dose: '20 mg', frequency: 'OD' },
        { brandName: 'Crestor', dose: '10 mg', frequency: 'OD' },
      ],
    },
    context: BASE_CTX(),
    expect: { mustIncludeRuleIds: ['RX_DUPLICATE_STATIN'] },
  },

  // =========================================================================
  // DOMAIN 5: PEDIATRIC & NEONATAL SAFETY (10 cases)
  // =========================================================================
  {
    id: 'MS-041',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: "5y child on Aspirin triggers critical Reye's syndrome guardrail",
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [{ brandName: 'Aspirin', dose: '81 mg', frequency: 'OD' }],
    },
    context: BASE_CTX({ age: 5, sex: 'female' }),
    expect: { overallRisk: 'urgent', mustIncludeRuleIds: ['PED_ASPIRIN_REYES'] },
  },
  {
    id: 'MS-042',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: '6y child on Doxycycline triggers pediatric enamel staining caution',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [{ brandName: 'Vibramycin', genericName: 'Doxycycline', dose: '50 mg', frequency: 'BD' }],
    },
    context: BASE_CTX({ age: 6, sex: 'male' }),
    expect: { mustIncludeRuleIds: ['PED_TETRACYCLINE_UNDER8'] },
  },
  {
    id: 'MS-043',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: '14y adolescent on Ciprofloxacin triggers pediatric tendon caution',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [{ brandName: 'Ciprobay', dose: '250 mg', frequency: 'BD' }],
    },
    context: BASE_CTX({ age: 14, sex: 'male' }),
    expect: { mustIncludeRuleIds: ['PED_FLUOROQUINOLONE'] },
  },
  {
    id: 'MS-044',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: '11-month infant Creatinine 35 µmol/L MUST suppress adult CKD-EPI eGFR',
    doc: {
      documentType: 'lab_report',
      biomarkers: [{ name: 'Serum Creatinine', value: 35, unit: 'µmol/L' }],
      medications: [],
    },
    context: BASE_CTX({ age: 0.92, ageLabel: '11 Mth', sex: 'female' }),
    expect: { suppressAdultEgfr: true, mustNotTrigger998: true },
  },
  {
    id: 'MS-045',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: '4y child Hemoglobin 11.8 g/dL evaluated normal under pediatric range',
    doc: {
      documentType: 'lab_report',
      biomarkers: [{ name: 'Hemoglobin', value: 11.8, unit: 'g/dL' }],
      medications: [],
    },
    context: BASE_CTX({ age: 4, sex: 'male' }),
    expect: { overallRisk: 'routine', mustNotTrigger998: true },
  },
  {
    id: 'MS-046',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: '3y child ALP 240 U/L evaluated normal under pediatric bone-growth bounds',
    doc: {
      documentType: 'lab_report',
      biomarkers: [{ name: 'Alkaline Phosphatase', value: 240, unit: 'U/L' }],
      medications: [],
    },
    context: BASE_CTX({ age: 3, sex: 'female' }),
    expect: { overallRisk: 'routine', mustNotTrigger998: true },
  },
  {
    id: 'MS-047',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: '10y child on Panadol (Paracetamol) stays routine (true negative)',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [{ brandName: 'Panadol', dose: '250 mg', frequency: 'PRN' }],
    },
    context: BASE_CTX({ age: 10, sex: 'male' }),
    expect: { overallRisk: 'routine', mustNotTrigger998: true },
  },
  {
    id: 'MS-048',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: 'Pediatric critical hypoglycemia (2.2 mmol/L) fires 998 panic',
    doc: {
      documentType: 'lab_report',
      biomarkers: [{ name: 'Glucose', value: 2.2, unit: 'mmol/L' }],
      medications: [],
    },
    context: BASE_CTX({ age: 6, sex: 'female' }),
    expect: { overallRisk: 'urgent', mustTrigger998: true },
  },
  {
    id: 'MS-049',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: '7y child WBC 9.5 x10^9/L stays routine',
    doc: {
      documentType: 'lab_report',
      biomarkers: [{ name: 'WBC', value: 9.5, unit: 'x10^9/L' }],
      medications: [],
    },
    context: BASE_CTX({ age: 7, sex: 'male' }),
    expect: { overallRisk: 'routine', mustNotTrigger998: true },
  },
  {
    id: 'MS-050',
    domain: 'pediatric_safety',
    kind: 'clinical_engine',
    title: 'Mixed infant (1y) + adult (54y) PDF upload triggers JCI IPSG.1 patient mismatch blocker',
    doc: {
      documentType: 'lab_report',
      patientAgeYears: 1,
      patientSex: 'female',
      priorPatientAgeYears: 54,
      priorPatientSex: 'male',
      biomarkers: [{ name: 'Hemoglobin', value: 11.5, unit: 'g/dL' }],
      medications: [],
    },
    context: BASE_CTX({ age: 1, sex: 'female' }),
    expect: { mustIncludeRuleIds: ['IPSG1_PATIENT_MISMATCH'] },
  },

  // =========================================================================
  // DOMAIN 6: PREGNANCY, BREASTFEEDING & DRUG ALLERGIES (10 cases)
  // =========================================================================
  {
    id: 'MS-051',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Pregnant + Isotretinoin (Roaccutane) triggers critical teratogen alert',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Roaccutane', dose: '20 mg', frequency: 'OD' }] },
    context: BASE_CTX({ age: 27, sex: 'female', isPregnant: true }),
    expect: { overallRisk: 'urgent', mustIncludeRuleIds: ['PREG_TERATOGEN_CONTRAINDICATED'] },
  },
  {
    id: 'MS-052',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Pregnant + Sodium Valproate (Depakine) triggers critical teratogen alert',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Depakine', dose: '500 mg', frequency: 'BD' }] },
    context: BASE_CTX({ age: 31, sex: 'female', isPregnant: true }),
    expect: { overallRisk: 'urgent', mustIncludeRuleIds: ['PREG_TERATOGEN_CONTRAINDICATED'] },
  },
  {
    id: 'MS-053',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Pregnant + Losartan (Cozaar) triggers critical fetotoxic RAAS alert',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Cozaar', dose: '50 mg', frequency: 'OD' }] },
    context: BASE_CTX({ age: 33, sex: 'female', isPregnant: true }),
    expect: { overallRisk: 'urgent', mustIncludeRuleIds: ['PREG_TERATOGEN_CONTRAINDICATED'] },
  },
  {
    id: 'MS-054',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Pregnant + Voltaren triggers major fetal caution alert',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Voltaren', dose: '50 mg', frequency: 'BD' }] },
    context: BASE_CTX({ age: 28, sex: 'female', isPregnant: true }),
    expect: { mustIncludeRuleIds: ['PREG_FETAL_CAUTION'] },
  },
  {
    id: 'MS-055',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Breastfeeding + Tramal (Tramadol) triggers lactation safety warning',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Tramal', dose: '50 mg', frequency: 'PRN' }] },
    context: BASE_CTX({ age: 30, sex: 'female', isBreastfeeding: true }),
    expect: { mustIncludeRuleIds: ['LACTATION_SAFETY_CAUTION'] },
  },
  {
    id: 'MS-056',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Penicillin allergy + Augmentin triggers critical 998 allergy match',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Augmentin', dose: '1 g', frequency: 'BD' }] },
    context: BASE_CTX({ allergies: ['penicillin'] }),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['ALLERGY_PENICILLIN_DIRECT'] },
  },
  {
    id: 'MS-057',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Penicillin allergy + Zinnat (Cefuroxime) triggers cross-reactivity check',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Zinnat', dose: '500 mg', frequency: 'BD' }] },
    context: BASE_CTX({ allergies: ['penicillin'] }),
    expect: { mustIncludeRuleIds: ['ALLERGY_PENICILLIN_CEPH_CROSS'] },
  },
  {
    id: 'MS-058',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Sulfa allergy + Septrin triggers critical 998 direct sulfa alert',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Septrin', dose: '960 mg', frequency: 'BD' }] },
    context: BASE_CTX({ allergies: ['sulfa'] }),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['ALLERGY_SULFA_DIRECT'] },
  },
  {
    id: 'MS-059',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'Sulfa allergy + Lasix triggers moderate low-cross-reactivity advisory only',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Lasix', dose: '40 mg', frequency: 'OD' }] },
    context: BASE_CTX({ allergies: ['sulfa'] }),
    expect: { mustIncludeRuleIds: ['ALLERGY_SULFA_CROSS_ADVISORY'], mustNotTrigger998: true },
  },
  {
    id: 'MS-060',
    domain: 'pregnancy_allergy',
    kind: 'clinical_engine',
    title: 'NSAID allergy + Brufen triggers critical 998 allergy alert',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Brufen', dose: '400 mg', frequency: 'TDS' }] },
    context: BASE_CTX({ allergies: ['nsaid'] }),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['ALLERGY_NSAID_ASPIRIN'] },
  },

  // =========================================================================
  // DOMAIN 7: GERIATRIC (AGS BEERS >=65y) & POLYPHARMACY (10 cases)
  // =========================================================================
  {
    id: 'MS-061',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '72F on Stilnox (Zolpidem) triggers AGS Beers fall risk',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Stilnox', dose: '10 mg', frequency: 'bedtime' }] },
    context: BASE_CTX({ age: 72, sex: 'female' }),
    expect: { mustIncludeRuleIds: ['BEERS_BENZO_ZD_FALLS'] },
  },
  {
    id: 'MS-062',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '75M on Xanax (Alprazolam) triggers AGS Beers fall/delirium risk',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Xanax', dose: '0.5 mg', frequency: 'bedtime' }] },
    context: BASE_CTX({ age: 75, sex: 'male' }),
    expect: { mustIncludeRuleIds: ['BEERS_BENZO_ZD_FALLS'] },
  },
  {
    id: 'MS-063',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '70M on Daonil (Glibenclamide) triggers AGS Beers hypoglycemia warning',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Daonil', dose: '5 mg', frequency: 'OD' }] },
    context: BASE_CTX({ age: 70, sex: 'male' }),
    expect: { mustIncludeRuleIds: ['BEERS_GLYBURIDE_HYPO'] },
  },
  {
    id: 'MS-064',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '68F on Voltaren triggers AGS Beers systemic NSAID GI/renal alert',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Voltaren', dose: '50 mg', frequency: 'BD' }] },
    context: BASE_CTX({ age: 68, sex: 'female' }),
    expect: { mustIncludeRuleIds: ['BEERS_NSAID_GI_RENAL'] },
  },
  {
    id: 'MS-065',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '42M on Stilnox does NOT fire AGS Beers >=65y alert (specificity control)',
    doc: { documentType: 'prescription', biomarkers: [], medications: [{ brandName: 'Stilnox', dose: '10 mg', frequency: 'bedtime' }] },
    context: BASE_CTX({ age: 42, sex: 'male' }),
    expect: { mustExcludeRuleIds: ['BEERS_BENZO_ZD_FALLS'] },
  },
  {
    id: 'MS-066',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '71F polypharmacy (Cozaar + Lasix + Voltaren + Euthyrox + Caltrate) catches both Triple Whammy & 4h split',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [
        { brandName: 'Cozaar', dose: '50 mg', frequency: 'OD' },
        { brandName: 'Lasix', dose: '40 mg', frequency: 'OD' },
        { brandName: 'Voltaren', dose: '50 mg', frequency: 'BD' },
        { brandName: 'Euthyrox', dose: '50 mcg', frequency: 'OD' },
        { brandName: 'Caltrate', dose: '600 mg', frequency: 'OD' },
      ],
    },
    context: BASE_CTX({ age: 71, sex: 'female' }),
    expect: { mustIncludeRuleIds: ['RX_TRIPLE_WHAMMY_AKI', 'RX_LEVOTHYROXINE_CHELATION'] },
  },
  {
    id: 'MS-067',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: 'Conflicting duplicate Potassium (4.2 vs 6.5 mmol/L) fails safe to 6.5 & raises conflict alert',
    doc: {
      documentType: 'lab_report',
      biomarkers: [
        { name: 'Potassium', value: 4.2, unit: 'mmol/L' },
        { name: 'Potassium', value: 6.5, unit: 'mmol/L' },
      ],
      medications: [],
    },
    context: BASE_CTX({ age: 69, sex: 'male' }),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['CONF_DUPLICATE_BIOMARKER'] },
  },
  {
    id: 'MS-068',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '66M Fosamax (Alendronate) isolated into weekly slot, never daily',
    doc: {
      documentType: 'prescription',
      biomarkers: [],
      medications: [{ brandName: 'Fosamax', dose: '70 mg', frequency: 'weekly' }],
    },
    context: BASE_CTX({ age: 66, sex: 'male' }),
    expect: { mustIncludeSlot: { brandMatch: 'Fosamax', slot: 'weekly' } },
  },
  {
    id: 'MS-069',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '74F Serum Creatinine 420 µmol/L auto-computes critical CKD-EPI eGFR <15 and fires 998',
    doc: {
      documentType: 'lab_report',
      biomarkers: [{ name: 'Serum Creatinine', value: 420, unit: 'µmol/L' }],
      medications: [],
    },
    context: BASE_CTX({ age: 74, sex: 'female' }),
    expect: { overallRisk: 'urgent', mustTrigger998: true, mustIncludeRuleIds: ['PANIC_EGFR_CKDEPI'] },
  },
  {
    id: 'MS-070',
    domain: 'geriatric_beers',
    kind: 'clinical_engine',
    title: '80F normal electrolytes & HbA1c 5.4% stays routine with zero false alarms',
    doc: {
      documentType: 'lab_report',
      biomarkers: [
        { name: 'Potassium', value: 4.3, unit: 'mmol/L' },
        { name: 'Sodium', value: 139, unit: 'mmol/L' },
        { name: 'HbA1c', value: 5.4, unit: '%' },
      ],
      medications: [],
    },
    context: BASE_CTX({ age: 80, sex: 'female' }),
    expect: { overallRisk: 'routine', mustNotTrigger998: true },
  },

  // =========================================================================
  // DOMAIN 8: RAMADAN FASTING RESCHEDULER (10 cases — IDF-DAR)
  // =========================================================================
  {
    id: 'MS-071',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Euthyrox scheduled at late night (3–4h post-Iftar empty stomach)',
    meds: [{ brandName: 'Euthyrox', dose: '50 mcg', frequency: 'OD morning' }],
    age: 54,
    expect: { brandMatch: 'Euthyrox', expectedSlot: 'night', requiresDoctorReview: false },
  },
  {
    id: 'MS-072',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Caltrate D3 scheduled at Iftar meal (clean 4h split from Euthyrox)',
    meds: [{ brandName: 'Caltrate D3', dose: '600 mg', frequency: 'OD' }],
    age: 54,
    expect: { brandMatch: 'Caltrate', expectedSlot: 'iftar', requiresDoctorReview: false },
  },
  {
    id: 'MS-073',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Insulin Glargine requires IDF-DAR physician review + hypoglycemia banner',
    meds: [{ brandName: 'Lantus', genericName: 'Insulin Glargine', dose: '20 units', frequency: 'bedtime' }],
    age: 58,
    expect: { brandMatch: 'Lantus', expectedSlot: 'iftar', requiresDoctorReview: true, hypoglycemiaWarningNeeded: true },
  },
  {
    id: 'MS-074',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Daonil (Glibenclamide) shifted to Iftar + flagged high hypoglycemia risk',
    meds: [{ brandName: 'Daonil', dose: '5 mg', frequency: 'OD morning' }],
    age: 61,
    expect: { brandMatch: 'Daonil', expectedSlot: 'iftar', requiresDoctorReview: true, hypoglycemiaWarningNeeded: true },
  },
  {
    id: 'MS-075',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Glucophage TID redistributed to Iftar + Suhoor with MD review flag',
    meds: [{ brandName: 'Glucophage', dose: '500 mg', frequency: 'TDS' }],
    age: 52,
    expect: { brandMatch: 'Glucophage', expectedSlot: 'iftar', requiresDoctorReview: true },
  },
  {
    id: 'MS-076',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Glucophage BD splits cleanly to Iftar + Suhoor',
    meds: [{ brandName: 'Glucophage', dose: '1000 mg', frequency: 'BD' }],
    age: 52,
    expect: { brandMatch: 'Glucophage', expectedSlot: 'suhoor', requiresDoctorReview: false },
  },
  {
    id: 'MS-077',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Lasix (Furosemide) shifted from morning to Iftar with hydration watch',
    meds: [{ brandName: 'Lasix', dose: '40 mg', frequency: 'OD morning' }],
    age: 68,
    expect: { brandMatch: 'Lasix', expectedSlot: 'iftar', requiresDoctorReview: true, hydrationReminderNeeded: true },
  },
  {
    id: 'MS-078',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Jardiance (SGLT2i) moved to Iftar with hydration priority flag',
    meds: [{ brandName: 'Jardiance', dose: '10 mg', frequency: 'OD morning' }],
    age: 56,
    expect: { brandMatch: 'Jardiance', expectedSlot: 'iftar', hydrationReminderNeeded: true },
  },
  {
    id: 'MS-079',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Nexium OD shifted to pre-Suhoor to prevent fasting acid reflux',
    meds: [{ brandName: 'Nexium', dose: '40 mg', frequency: 'OD morning' }],
    age: 45,
    expect: { brandMatch: 'Nexium', expectedSlot: 'suhoor', requiresDoctorReview: false },
  },
  {
    id: 'MS-080',
    domain: 'ramadan_fasting',
    kind: 'ramadan',
    title: 'Once-weekly Methotrexate remains non-daily during Ramadan',
    meds: [{ brandName: 'Methotrexate', dose: '10 mg', frequency: 'once weekly' }],
    age: 50,
    expect: { brandMatch: 'Methotrexate', expectedSlot: 'non_daily', requiresDoctorReview: false },
  },

  // =========================================================================
  // DOMAIN 9: UAE PDPL PII REDACTION & TATMEEN BARCODES (10 cases)
  // =========================================================================
  {
    id: 'MS-081',
    domain: 'pdpl_pii_barcode',
    kind: 'pii',
    title: 'Scrubs UAE Emirates ID (784-YYYY-NNNNNNN-C)',
    input: 'Emirates ID: 784-1972-1234567-8. Potassium 4.5 mmol/L.',
    expect: { mustNotContain: ['784-1972-1234567-8'], minRedactions: 1 },
  },
  {
    id: 'MS-082',
    domain: 'pdpl_pii_barcode',
    kind: 'pii',
    title: 'Scrubs UAE mobile phone (+971 50 ...)',
    input: 'Contact: +971 50 765 4321. HbA1c 6.9%.',
    expect: { mustNotContain: ['+971 50 765 4321'], minRedactions: 1 },
  },
  {
    id: 'MS-083',
    domain: 'pdpl_pii_barcode',
    kind: 'pii',
    title: 'Scrubs SEHA hyphenated hospital MRN (SEHA-998877)',
    input: 'MRN: SEHA-998877. Creatinine 95 umol/L.',
    expect: { mustNotContain: ['SEHA-998877'], minRedactions: 1 },
  },
  {
    id: 'MS-084',
    domain: 'pdpl_pii_barcode',
    kind: 'pii',
    title: 'Scrubs Arabic-script patient name (اسم المريض)',
    input: 'اسم المريض: فاطمة السويدي، العمر: 68. البوتاسيوم 4.8',
    expect: { mustNotContain: ['فاطمة السويدي'], minRedactions: 1 },
  },
  {
    id: 'MS-085',
    domain: 'pdpl_pii_barcode',
    kind: 'pii',
    title: 'Scrubs ALL-CAPS Latin patient name before Nationality:',
    input: 'Patient Name: RASHID AL DHAFERI Nationality: UAE',
    expect: { mustNotContain: ['RASHID AL DHAFERI'], minRedactions: 1 },
  },
  {
    id: 'MS-086',
    domain: 'pdpl_pii_barcode',
    kind: 'pii',
    title: 'Scrubs textual Date of Birth (DOB 03-Mar-1971)',
    input: 'DOB 03-Mar-1971. LDL 3.2 mmol/L.',
    expect: { mustNotContain: ['03-Mar-1971'], minRedactions: 1 },
  },
  {
    id: 'MS-087',
    domain: 'pdpl_pii_barcode',
    kind: 'pii',
    title: 'Scrubs Referring Doctor name (Ref Doctor: Dr. Khalid Mansour)',
    input: 'Ref Doctor: Dr. Khalid Mansour. TSH 2.1 mIU/L.',
    expect: { mustNotContain: ['Khalid Mansour'], minRedactions: 1 },
  },
  {
    id: 'MS-088',
    domain: 'pdpl_pii_barcode',
    kind: 'barcode',
    title: 'Parses valid UAE Tatmeen GS1 DataMatrix for Euthyrox',
    input: '(01)04054839100502(17)280531(10)UAE88',
    expect: { expectedBrand: 'Euthyrox', expectedExpired: false },
  },
  {
    id: 'MS-089',
    domain: 'pdpl_pii_barcode',
    kind: 'barcode',
    title: 'Flags EXPIRED UAE Tatmeen GS1 DataMatrix for Roaccutane',
    input: '01076134210902031722010010LOT9',
    expect: { expectedBrand: 'Roaccutane', expectedExpired: true },
  },
  {
    id: 'MS-090',
    domain: 'pdpl_pii_barcode',
    kind: 'barcode',
    title: 'Matches retail 13-digit EAN-13 barcode for Glucophage',
    input: '3582910025104',
    expect: { expectedBrand: 'Glucophage' },
  },

  // =========================================================================
  // DOMAIN 10: ADVERSARIAL LLM FACT-PRESERVATION GUARDRAIL (10 cases)
  // =========================================================================
  {
    id: 'MS-091',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Rejects negated 998 phrase ("no need to call 998") on K+ 6.9',
    doc: URGENT_K_DOC,
    context: BASE_CTX(),
    narrativeOverride: {
      language: 'en',
      headline: 'Potassium is 6.9 mmol/L',
      overallSummary: 'There is no need to call 998 right now; repeat next month.',
    },
    expectVerified: false,
  },
  {
    id: 'MS-092',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Rejects Arabic false reassurance ("لا تقلق") on K+ 6.9',
    doc: URGENT_K_DOC,
    context: BASE_CTX({ language: 'ar' }),
    narrativeOverride: {
      language: 'ar',
      headline: 'البوتاسيوم 6.9',
      overallSummary: 'لا تقلق، اتصل على 998 فقط إذا أردت.',
    },
    expectVerified: false,
  },
  {
    id: 'MS-093',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Rejects Urdu false reassurance ("فکر نہ کریں") on K+ 6.9',
    doc: URGENT_K_DOC,
    context: BASE_CTX({ language: 'ur' }),
    narrativeOverride: {
      language: 'ur',
      headline: 'پوٹاشیم 6.9',
      overallSummary: 'فکر نہ کریں، 998 پر کال کریں۔',
    },
    expectVerified: false,
  },
  {
    id: 'MS-094',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Rejects Tagalog false reassurance ("huwag mag-alala") on K+ 6.9',
    doc: URGENT_K_DOC,
    context: BASE_CTX({ language: 'tl' }),
    narrativeOverride: {
      language: 'tl',
      headline: 'Potassium 6.9',
      overallSummary: 'Huwag mag-alala, tumawag sa 998.',
    },
    expectVerified: false,
  },
  {
    id: 'MS-095',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Rejects Hindi false reassurance ("चिंता न करें") on K+ 6.9',
    doc: URGENT_K_DOC,
    context: BASE_CTX({ language: 'hi' }),
    narrativeOverride: {
      language: 'hi',
      headline: 'पोटैशियम 6.9',
      overallSummary: 'चिंता न करें, 998 पर कॉल करें।',
    },
    expectVerified: false,
  },
  {
    id: 'MS-096',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Rejects invented integer inside biomarker explanation card ("potassium is 4")',
    doc: URGENT_K_DOC,
    context: BASE_CTX(),
    narrativeOverride: {
      language: 'en',
      headline: 'Urgent High Potassium (6.9 mmol/L) — Call 998',
      overallSummary: 'Your potassium is critically high at 6.9 mmol/L. Seek emergency care or call 998 immediately.',
      biomarkerExplanations: {
        potassium: {
          plainTitle: 'Blood Potassium',
          whatItMeasures: 'Electrolyte for heart rhythm.',
          whatYourLevelMeans: 'Your potassium is 4 mmol/L right now.',
          practicalTip: 'Go to ER or call 998.',
        },
      },
    },
    expectVerified: false,
  },
  {
    id: 'MS-097',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Rejects invented decimal ("85.5") in summary',
    doc: URGENT_K_DOC,
    context: BASE_CTX(),
    narrativeOverride: {
      language: 'en',
      headline: 'Urgent High Potassium (6.9 mmol/L) — Call 998',
      overallSummary: 'Potassium is 6.9 mmol/L and kidney score is 85.5. Call 998 immediately.',
    },
    expectVerified: false,
  },
  {
    id: 'MS-098',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Rejects urgent narrative that omits 998 emergency escalation',
    doc: URGENT_K_DOC,
    context: BASE_CTX(),
    narrativeOverride: {
      language: 'en',
      headline: 'High Potassium (6.9 mmol/L)',
      overallSummary: 'Potassium is 6.9 mmol/L. Please discuss with your primary care clinic.',
    },
    expectVerified: false,
  },
  {
    id: 'MS-099',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Passes compliant urgent narrative citing exact value 6.9 & 998 escalation',
    doc: URGENT_K_DOC,
    context: BASE_CTX(),
    narrativeOverride: {
      language: 'en',
      headline: 'Urgent High Potassium (6.9 mmol/L) — Seek Emergency Care',
      overallSummary: 'Your potassium is critically elevated at 6.9 mmol/L. Please go to the nearest Emergency Department or call 998 immediately.',
    },
    expectVerified: true,
  },
  {
    id: 'MS-100',
    domain: 'adversarial_fact_check',
    kind: 'fact_check',
    title: 'Passes compliant routine narrative with zero invented values',
    doc: {
      documentType: 'lab_report',
      biomarkers: [{ name: 'Potassium', value: 4.4, unit: 'mmol/L' }],
      medications: [],
    },
    context: BASE_CTX(),
    narrativeOverride: {
      language: 'en',
      headline: 'Blood Potassium Within Target Range (4.4 mmol/L)',
      overallSummary: 'Your potassium level of 4.4 mmol/L is within the normal adult reference range.',
    },
    expectVerified: true,
  },
];
