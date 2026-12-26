import { describe, expect, it } from 'vitest';
import { evaluateClinicalDocument } from '../engine';
import { evaluateMedications } from '../medications';
import { evaluateVitalsMedicationFusion } from '../vitals';
import { runWhatIfCascade } from '../whatIfCascade';

describe('Conference Showstopper #1: Connected What-If Lab -> Medication Cascade', () => {
  it('recomputes CKD-EPI 2021 eGFR live and escalates Glucophage + Voltaren when Creatinine rises to 245 umol/L', () => {
    const baseEval = evaluateClinicalDocument(
      {
        documentType: 'mixed',
        biomarkers: [
          { name: 'Serum Creatinine', value: 88, unit: 'µmol/L' },
          { name: 'Potassium', value: 4.4, unit: 'mmol/L' },
        ],
        medications: [
          { brandName: 'Glucophage', dose: '1000 mg', frequency: 'BD' },
          { brandName: 'Voltaren', dose: '50 mg', frequency: 'BD' },
        ],
      },
      { age: 62, sex: 'male', unitSystem: 'SI', language: 'en' },
    );

    expect(baseEval.overallRisk).not.toBe('urgent');
    const cascade = runWhatIfCascade(baseEval, { creatinine: 245, potassium: 6.3 });

    expect(cascade.egfrBefore).toBeGreaterThan(60);
    expect(cascade.egfrAfter).toBeLessThan(30);
    expect(cascade.riskAfter).toBe('urgent');
    expect(cascade.newlyTriggeredAlerts.some((a) => a.ruleId === 'CROSS_METFORMIN_EGFR')).toBe(true);
    expect(cascade.newlyTriggeredAlerts.some((a) => a.ruleId === 'PANIC_POTASSIUM')).toBe(true);

    const glucophageTransition = cascade.medTransitions.find((m) =>
      m.brandName.toLowerCase().includes('glucophage'),
    );
    expect(glucophageTransition?.afterFlagged).toBe(true);
    expect(glucophageTransition?.direction).toBe('escalated');
    expect(cascade.latencyMs).toBeLessThan(50);
  });

  it('resolves urgent alerts cleanly when simulating recovery back to normal ranges', () => {
    const urgentEval = evaluateClinicalDocument(
      {
        documentType: 'mixed',
        biomarkers: [
          { name: 'Serum Creatinine', value: 240, unit: 'µmol/L' },
          { name: 'Potassium', value: 6.3, unit: 'mmol/L' },
        ],
        medications: [{ brandName: 'Glucophage', dose: '1000 mg', frequency: 'BD' }],
      },
      { age: 62, sex: 'male', unitSystem: 'SI', language: 'en' },
    );
    expect(urgentEval.overallRisk).toBe('urgent');

    const recovery = runWhatIfCascade(urgentEval, { creatinine: 78, potassium: 4.3 });
    expect(recovery.riskAfter).toBe('routine');
    expect(recovery.resolvedAlerts.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Conference Showstopper #3: Apple HealthKit / Home Vitals <-> Medication Fusion', () => {
  it('flags critical 998 bradycardia on Concor (HR 44 bpm) and hypotension on Cozaar + Lasix (BP 84/52)', () => {
    const { medications } = evaluateMedications(
      [
        { brandName: 'Concor', dose: '5 mg', frequency: 'OD' },
        { brandName: 'Cozaar', dose: '50 mg', frequency: 'OD' },
        { brandName: 'Lasix', dose: '40 mg', frequency: 'OD' },
      ],
      [],
      70,
    );

    const alerts = evaluateVitalsMedicationFusion(
      { heartRateBpm: 44, systolicBp: 84, diastolicBp: 52, spo2Percent: 97 },
      medications,
    );

    const brady = alerts.find((a) => a.ruleId === 'VITALS_BRADYCARDIA_MED_HOLD');
    const hypo = alerts.find((a) => a.ruleId === 'VITALS_HYPOTENSION_FALL_RISK');
    expect(brady?.severity).toBe('critical');
    expect(brady?.emergencyNumber).toBe('998');
    expect(hypo).toBeDefined();
  });

  it('flags hypertensive crisis (192/122), low SpO2 (89%), and rapid heart-failure fluid weight gain (+2.8 kg)', () => {
    const { medications } = evaluateMedications(
      [{ brandName: 'Lasix', dose: '40 mg', frequency: 'OD' }],
      [],
      68,
    );

    const alerts = evaluateVitalsMedicationFusion(
      { systolicBp: 192, diastolicBp: 122, spo2Percent: 89, weightDeltaKg3Days: 2.8 },
      medications,
    );

    expect(alerts.find((a) => a.ruleId === 'VITALS_HYPERTENSIVE_CRISIS')?.emergencyNumber).toBe('998');
    expect(alerts.find((a) => a.ruleId === 'VITALS_HYPOXEMIA_998')?.emergencyNumber).toBe('998');
    expect(alerts.find((a) => a.ruleId === 'VITALS_HF_WEIGHT_GAIN')?.severity).toBe('major');
  });

  it('produces zero false alerts for normal resting vitals', () => {
    const { medications } = evaluateMedications(
      [{ brandName: 'Concor', dose: '5 mg', frequency: 'OD' }],
      [],
      58,
    );
    const alerts = evaluateVitalsMedicationFusion(
      { heartRateBpm: 68, systolicBp: 122, diastolicBp: 78, spo2Percent: 98, weightDeltaKg3Days: 0.2 },
      medications,
    );
    expect(alerts).toHaveLength(0);
  });
});
