import type { ClinicalAlert, EvaluatedMedication } from './types';

export interface HomeVitalsSnapshot {
  heartRateBpm?: number;
  systolicBp?: number;
  diastolicBp?: number;
  spo2Percent?: number;
  bloodGlucoseMmol?: number;
  /** Rapid 1-3 day body weight change in kg (positive = sudden fluid gain) */
  weightDeltaKg3Days?: number;
  sourceLabel?: string;
}

/**
 * Deterministic Apple HealthKit / Home BP Cuff & Glucometer Vitals <-> Prescription Safety Fusion.
 * Cross-checks live home or wearable vitals against active medications in <1ms without LLM guesswork.
 */
export function evaluateVitalsMedicationFusion(
  vitals: HomeVitalsSnapshot,
  medications: EvaluatedMedication[],
): ClinicalAlert[] {
  const alerts: ClinicalAlert[] = [];

  const byClasses = (...classes: string[]) =>
    medications.filter((m) => classes.includes(m.drugClass));
  const brandJoin = (list: EvaluatedMedication[]) =>
    Array.from(new Set(list.map((m) => m.brandName))).join('/');

  // 1. Severe Hypoxemia (Apple Watch Ultra 2 / Pulse Oximeter SpO2 < 92%)
  if (
    typeof vitals.spo2Percent === 'number' &&
    Number.isFinite(vitals.spo2Percent) &&
    vitals.spo2Percent > 40 &&
    vitals.spo2Percent < 92
  ) {
    alerts.push({
      id: 'vitals-hypoxemia-critical',
      severity: 'critical',
      category: 'panic_value',
      title: `CRITICAL LOW OXYGEN (SpO2 ${vitals.spo2Percent}%) — Seek Emergency Care`,
      clinicalRationale: `Blood oxygen saturation of ${vitals.spo2Percent}% is below the 92% safety floor, indicating potential respiratory or cardiac distress.`,
      recommendedAction:
        'Recheck on a warm finger while sitting upright. If confirmed below 92% or accompanied by shortness of breath/chest pain, call 998 immediately.',
      involvedItems: [`SpO2 (${vitals.spo2Percent}%)`],
      emergencyNumber: '998',
      ruleId: 'VITALS_HYPOXEMIA_998',
    });
  }

  // 2. Bradycardia (HR < 50 bpm) + Rate-Lowering Cardiac Meds (Beta-Blocker, Digoxin, Non-DHP CCB, Ivabradine)
  if (
    typeof vitals.heartRateBpm === 'number' &&
    Number.isFinite(vitals.heartRateBpm) &&
    vitals.heartRateBpm > 20 &&
    vitals.heartRateBpm < 50
  ) {
    const rateLowerers = byClasses(
      'beta_blocker',
      'cardiac_glycoside',
      'ccb_non_dhp',
      'if_channel_blocker',
      'antiarrhythmic',
    );
    const isCriticalHr = vitals.heartRateBpm < 45;
    if (rateLowerers.length > 0 || isCriticalHr) {
      alerts.push({
        id: 'vitals-bradycardia-meds',
        severity: isCriticalHr ? 'critical' : 'major',
        category: 'drug_interaction',
        title:
          rateLowerers.length > 0
            ? `${isCriticalHr ? 'CRITICAL ' : ''}Slow Heart Rate (${vitals.heartRateBpm} bpm) While Taking ${brandJoin(rateLowerers)}`
            : `CRITICAL Slow Heart Rate (${vitals.heartRateBpm} bpm)`,
        clinicalRationale:
          rateLowerers.length > 0
            ? `Resting heart rate is ${vitals.heartRateBpm} bpm while active heart-rate-lowering medication (${brandJoin(rateLowerers)}) is prescribed, raising risk of dizziness, fainting, or heart block.`
            : `Heart rate of ${vitals.heartRateBpm} bpm is dangerously low and warrants immediate clinical evaluation.`,
        recommendedAction: isCriticalHr
          ? 'Sit or lie down safely. Contact your physician urgently before taking the next rate-lowering dose — call 998 immediately if dizzy, faint, or short of breath.'
          : 'Contact your cardiologist or prescribing doctor before your next dose to review whether a dose adjustment is needed.',
        involvedItems: [
          `Heart Rate (${vitals.heartRateBpm} bpm)`,
          ...rateLowerers.map((m) => `${m.brandName} (${m.genericName})`),
        ],
        emergencyNumber: isCriticalHr ? '998' : undefined,
        ruleId: 'VITALS_BRADYCARDIA_MED_HOLD',
      });
    }
  }

  // 3. Hypertensive Crisis (SBP >= 180 or DBP >= 120 mmHg)
  const sbp = vitals.systolicBp;
  const dbp = vitals.diastolicBp;
  if (
    (typeof sbp === 'number' && Number.isFinite(sbp) && sbp >= 180) ||
    (typeof dbp === 'number' && Number.isFinite(dbp) && dbp >= 120)
  ) {
    const bpText = `${sbp ?? '—'}/${dbp ?? '—'} mmHg`;
    alerts.push({
      id: 'vitals-hypertensive-crisis',
      severity: 'critical',
      category: 'panic_value',
      title: `URGENT: Hypertensive Crisis Reading (${bpText})`,
      clinicalRationale: `Blood pressure at or above 180/120 mmHg carries urgent risk of stroke, chest pain, or acute organ injury.`,
      recommendedAction:
        'Rest quietly 5 minutes and recheck once. If still ≥ 180/120 mmHg — or immediately if chest pain, vision change, headache, or numbness occurs — call 998 or go to Emergency.',
      involvedItems: [`Blood Pressure (${bpText})`],
      emergencyNumber: '998',
      ruleId: 'VITALS_HYPERTENSIVE_CRISIS',
    });
  }

  // 4. Hypotension (SBP < 90 or DBP < 60 mmHg) + BP-Lowering Meds
  if (
    (typeof sbp === 'number' && Number.isFinite(sbp) && sbp > 40 && sbp < 90) ||
    (typeof dbp === 'number' && Number.isFinite(dbp) && dbp > 25 && dbp < 60)
  ) {
    const bpLowerers = byClasses(
      'ace_inhibitor',
      'arb',
      'arni',
      'ccb_dhp',
      'ccb_non_dhp',
      'beta_blocker',
      'loop_diuretic',
      'thiazide_diuretic',
      'alpha_blocker',
      'nitrate',
    );
    const isCriticalBp = typeof sbp === 'number' && sbp < 80;
    if (bpLowerers.length > 0 || isCriticalBp) {
      const bpText = `${sbp ?? '—'}/${dbp ?? '—'} mmHg`;
      alerts.push({
        id: 'vitals-hypotension-meds',
        severity: isCriticalBp ? 'critical' : 'major',
        category: 'drug_interaction',
        title: `Low Blood Pressure (${bpText}) With Active BP-Lowering Meds`,
        clinicalRationale: `Measured blood pressure (${bpText}) is low while taking ${
          bpLowerers.length > 0 ? brandJoin(bpLowerers) : 'blood-pressure therapy'
        }, elevating fainting, hip-fall, and kidney hypoperfusion risk in UAE heat.`,
        recommendedAction: isCriticalBp
          ? 'Lie flat with legs elevated, avoid standing suddenly, and call 998 or seek emergency care immediately.'
          : 'Hydrate safely (if not fluid-restricted), rise slowly, and check with your doctor before taking your next BP/water pill dose.',
        involvedItems: [
          `Blood Pressure (${bpText})`,
          ...bpLowerers.map((m) => `${m.brandName} (${m.genericName})`),
        ],
        emergencyNumber: isCriticalBp ? '998' : undefined,
        ruleId: 'VITALS_HYPOTENSION_FALL_RISK',
      });
    }
  }

  // 5. Rapid Heart-Failure Fluid Weight Gain (>= +2.0 kg in 1-3 days)
  if (
    typeof vitals.weightDeltaKg3Days === 'number' &&
    Number.isFinite(vitals.weightDeltaKg3Days) &&
    vitals.weightDeltaKg3Days >= 2.0
  ) {
    const diuretics = byClasses('loop_diuretic', 'thiazide_diuretic', 'k_sparing_diuretic', 'arni');
    alerts.push({
      id: 'vitals-fluid-weight-gain',
      severity: 'major',
      category: 'renal_caution',
      title: `Rapid Fluid Weight Gain (+${vitals.weightDeltaKg3Days.toFixed(1)} kg in ≤3 Days)`,
      clinicalRationale: `Gaining ≥ 2 kg over 1–3 days is a classic early warning sign of fluid retention${
        diuretics.length > 0 ? ` requiring prompt heart/kidney review alongside ${brandJoin(diuretics)}` : ''
      }.`,
      recommendedAction:
        'Call your cardiologist or heart-failure clinic today to review fluid status and diuretic dosing; seek emergency care (998) if breathing worsens when lying flat.',
      involvedItems: [
        `Weight Gain (+${vitals.weightDeltaKg3Days.toFixed(1)} kg)`,
        ...diuretics.map((m) => m.brandName),
      ],
      ruleId: 'VITALS_HF_WEIGHT_GAIN',
    });
  }

  // 6. Home Glucometer Hypoglycemia (< 3.9 mmol/L) + Insulin / Sulfonylurea
  if (
    typeof vitals.bloodGlucoseMmol === 'number' &&
    Number.isFinite(vitals.bloodGlucoseMmol) &&
    vitals.bloodGlucoseMmol > 0.5 &&
    vitals.bloodGlucoseMmol < 3.9
  ) {
    const hypoMeds = byClasses('insulin', 'sulfonylurea');
    const isSevere = vitals.bloodGlucoseMmol <= 3.0;
    alerts.push({
      id: 'vitals-glucometer-hypo',
      severity: isSevere ? 'critical' : 'major',
      category: 'panic_value',
      title: `${isSevere ? 'CRITICAL ' : ''}Home Glucometer Low Blood Sugar (${vitals.bloodGlucoseMmol} mmol/L)`,
      clinicalRationale: `Home blood glucose (${vitals.bloodGlucoseMmol} mmol/L) is below 3.9 mmol/L${
        hypoMeds.length > 0 ? ` while using ${brandJoin(hypoMeds)}` : ''
      }.`,
      recommendedAction: isSevere
        ? 'Take 15g fast-acting sugar (juice/glucose tabs) if awake and able to swallow; if drowsy, confused, or unable to swallow, call 998 immediately.'
        : 'Follow the 15-15 rule (15g fast sugar, recheck in 15 min) and contact your doctor to review diabetes dosing.',
      involvedItems: [
        `Home Glucose (${vitals.bloodGlucoseMmol} mmol/L)`,
        ...hypoMeds.map((m) => m.brandName),
      ],
      emergencyNumber: isSevere ? '998' : undefined,
      ruleId: 'VITALS_HYPOGLYCEMIA_RX',
    });
  }

  return alerts;
}
