import { evaluateClinicalDocument } from './engine';
import type {
  ClinicalAlert,
  EvaluatedMedication,
  RawExtractedDocument,
  VerifiedClinicalEvaluation,
} from './types';

export interface MedicationCascadeTransition {
  medId: string;
  brandName: string;
  genericName: string;
  beforeFlagged: boolean;
  afterFlagged: boolean;
  beforeSummary?: string;
  afterSummary?: string;
  direction: 'escalated' | 'cleared' | 'unchanged';
}

export interface WhatIfCascadeResult {
  simulatedEvaluation: VerifiedClinicalEvaluation;
  newlyTriggeredAlerts: ClinicalAlert[];
  resolvedAlerts: ClinicalAlert[];
  medTransitions: MedicationCascadeTransition[];
  egfrBefore?: number;
  egfrAfter?: number;
  riskBefore: VerifiedClinicalEvaluation['overallRisk'];
  riskAfter: VerifiedClinicalEvaluation['overallRisk'];
  latencyMs: number;
}

/**
 * Connected Lab -> CKD-EPI 2021 eGFR -> Medication Safety Cascade Simulator.
 * Re-evaluates the entire clinical document deterministically in <2ms when any biomarker
 * value is simulated (e.g., dragging Serum Creatinine from 95 -> 240 umol/L immediately
 * drops CKD-EPI eGFR <30 and flips Metformin/NSAIDs/Nitrofurantoin into active holds).
 */
export function runWhatIfCascade(
  baseEvaluation: VerifiedClinicalEvaluation,
  siOverridesByCanonicalId: Record<string, number>,
): WhatIfCascadeResult {
  const t0 = performance.now();

  const overrideEntries = Object.entries(siOverridesByCanonicalId).filter(
    ([, val]) => typeof val === 'number' && Number.isFinite(val) && val >= 0,
  );

  // If Creatinine is being simulated, omit any previously printed eGFR so CKD-EPI 2021 recomputes live!
  const simulatingCreatinine = overrideEntries.some(([k]) => k === 'creatinine');

  const rawBiomarkers: RawExtractedDocument['biomarkers'] = [];
  const seenCanonical = new Set<string>();

  for (const bio of baseEvaluation.biomarkers) {
    if (bio.isCalculated) continue;
    if (simulatingCreatinine && bio.canonicalId === 'egfr' && siOverridesByCanonicalId.egfr === undefined) {
      continue;
    }
    seenCanonical.add(bio.canonicalId);
    const overrideVal = siOverridesByCanonicalId[bio.canonicalId];
    rawBiomarkers.push({
      name: bio.displayName,
      value: overrideVal !== undefined ? overrideVal : bio.siValue,
      unit: bio.siUnit,
    });
  }

  // Allow injecting a simulated biomarker (e.g. Creatinine or Potassium) even if the base case only had prescriptions
  const fallbackMeta: Record<string, { name: string; unit: string }> = {
    creatinine: { name: 'Serum Creatinine', unit: 'µmol/L' },
    potassium: { name: 'Potassium', unit: 'mmol/L' },
    egfr: { name: 'eGFR', unit: 'mL/min/1.73m²' },
    glucose_fasting: { name: 'Fasting Glucose', unit: 'mmol/L' },
    inr: { name: 'INR', unit: '' },
    alt: { name: 'ALT', unit: 'U/L' },
    ck: { name: 'Creatine Kinase', unit: 'U/L' },
    bicarbonate: { name: 'Bicarbonate', unit: 'mmol/L' },
  };
  for (const [canonicalId, val] of overrideEntries) {
    if (!seenCanonical.has(canonicalId) && fallbackMeta[canonicalId]) {
      rawBiomarkers.push({
        name: fallbackMeta[canonicalId].name,
        value: val,
        unit: fallbackMeta[canonicalId].unit,
      });
    }
  }

  const rawMeds: RawExtractedDocument['medications'] = baseEvaluation.medications.map((m) => ({
    brandName: m.brandName,
    genericName: m.genericName,
    dose: m.dose,
    frequency: m.frequencyRaw,
    timingNotes: m.timingInstruction,
    duration: m.duration,
  }));

  const simulatedEvaluation = evaluateClinicalDocument(
    {
      documentType: rawBiomarkers.length > 0 && rawMeds.length > 0 ? 'mixed' : baseEvaluation.documentType,
      reportDate: baseEvaluation.reportDate,
      facilityName: baseEvaluation.facilityName,
      biomarkers: rawBiomarkers,
      medications: rawMeds,
    },
    baseEvaluation.patientContext,
  );

  const baseRuleKeys = new Set(baseEvaluation.alerts.map((a) => `${a.ruleId}:${a.id}`));
  const simRuleKeys = new Set(simulatedEvaluation.alerts.map((a) => `${a.ruleId}:${a.id}`));

  const newlyTriggeredAlerts = simulatedEvaluation.alerts.filter(
    (a) => !baseRuleKeys.has(`${a.ruleId}:${a.id}`),
  );
  const resolvedAlerts = baseEvaluation.alerts.filter(
    (a) => !simRuleKeys.has(`${a.ruleId}:${a.id}`),
  );

  const baseMedMap = new Map<string, EvaluatedMedication>();
  for (const m of baseEvaluation.medications) baseMedMap.set(m.id, m);

  const medTransitions: MedicationCascadeTransition[] = simulatedEvaluation.medications.map((simMed) => {
    const baseMed = baseMedMap.get(simMed.id);
    const beforeFlagged = Boolean(baseMed?.hasSafetyFlag);
    const afterFlagged = Boolean(simMed.hasSafetyFlag);
    const direction: MedicationCascadeTransition['direction'] =
      !beforeFlagged && afterFlagged
        ? 'escalated'
        : beforeFlagged && !afterFlagged
          ? 'cleared'
          : beforeFlagged && afterFlagged && baseMed?.safetyFlagSummary !== simMed.safetyFlagSummary
            ? 'escalated'
            : 'unchanged';
    return {
      medId: simMed.id,
      brandName: simMed.brandName,
      genericName: simMed.genericName,
      beforeFlagged,
      afterFlagged,
      beforeSummary: baseMed?.safetyFlagSummary,
      afterSummary: simMed.safetyFlagSummary,
      direction,
    };
  });

  const egfrBefore = baseEvaluation.biomarkers.find((b) => b.canonicalId === 'egfr')?.siValue;
  const egfrAfter = simulatedEvaluation.biomarkers.find((b) => b.canonicalId === 'egfr')?.siValue;

  return {
    simulatedEvaluation,
    newlyTriggeredAlerts,
    resolvedAlerts,
    medTransitions,
    egfrBefore,
    egfrAfter,
    riskBefore: baseEvaluation.overallRisk,
    riskAfter: simulatedEvaluation.overallRisk,
    latencyMs: Number((performance.now() - t0).toFixed(2)),
  };
}
