import type { EvaluatedMedication } from './types';

export type RamadanSlot = 'suhoor' | 'iftar' | 'night' | 'non_daily';

export interface RamadanScheduledMedication {
  medication: EvaluatedMedication;
  ramadanSlots: RamadanSlot[];
  ramadanGuidance: string;
  requiresDoctorReview: boolean;
  riskTag?: string;
}

export interface RamadanScheduleSummary {
  items: RamadanScheduledMedication[];
  doctorReviewCount: number;
  hydrationReminderNeeded: boolean;
  hypoglycemiaWarningNeeded: boolean;
}

/**
 * Deterministic IDF-DAR (International Diabetes Federation & Diabetes and Ramadan Alliance)
 * & Clinical Pharmacology Ramadan Fasting Medication Rescheduler.
 *
 * Maps standard daily prescriptions into Suhoor (pre-dawn), Iftar (sunset), and Late Night
 * windows while flagging high-risk regimens (Insulin, Sulfonylureas, TID/QID schedules,
 * Diuretics/SGLT2i dehydration risk, Levothyroxine 4h separation) for physician review.
 */
export function buildRamadanSchedule(
  medications: EvaluatedMedication[],
): RamadanScheduleSummary {
  let doctorReviewCount = 0;
  let hydrationReminderNeeded = false;
  let hypoglycemiaWarningNeeded = false;

  const items: RamadanScheduledMedication[] = medications.map((med) => {
    const isWeekly = med.slots.includes('weekly');
    const isPrn = med.slots.includes('as_needed');

    if (isWeekly || isPrn) {
      return {
        medication: med,
        ramadanSlots: ['non_daily'],
        ramadanGuidance: isWeekly
          ? 'Keep on your exact ONCE-WEEKLY day — take after Iftar or at Suhoor (never take daily).'
          : 'Use only as needed during non-fasting hours (Iftar to Suhoor) unless urgent medical care is required.',
        requiresDoctorReview: false,
      };
    }

    const dailyCount = med.slots.filter(
      (s) => s === 'morning' || s === 'afternoon' || s === 'evening' || s === 'bedtime',
    ).length;
    const cls = med.drugClass;
    const genericLower = med.genericName.toLowerCase();

    // 1. Levothyroxine (Euthyrox): Needs empty stomach & 4h separation from Calcium/Iron
    if (cls === 'thyroid_hormone') {
      return {
        medication: med,
        ramadanSlots: ['night'],
        ramadanGuidance:
          'Take at bedtime (at least 3–4 hours after Iftar on an empty stomach) OR 30–60 min before Suhoor. Keep 4 hours away from Calcium, Iron, and antacids.',
        requiresDoctorReview: false,
        riskTag: 'Empty Stomach · 4h Split',
      };
    }

    // 2. Polyvalent Cations (Calcium / Iron / Magnesium / Antacids) -> Iftar with meal (separates cleanly from bedtime/Suhoor thyroid!)
    if (
      cls === 'calcium_supplement' ||
      cls === 'iron_supplement' ||
      cls === 'magnesium_supplement' ||
      cls === 'antacid_cation'
    ) {
      return {
        medication: med,
        ramadanSlots: ['iftar'],
        ramadanGuidance:
          'Take with your Iftar meal so it stays at least 4 hours away from bedtime or pre-Suhoor Levothyroxine or antibiotics.',
        requiresDoctorReview: false,
        riskTag: 'With Iftar Meal',
      };
    }

    // 3. Insulin -> ALWAYS requires physician IDF-DAR adjustment before fasting
    if (cls === 'insulin') {
      doctorReviewCount++;
      hypoglycemiaWarningNeeded = true;
      return {
        medication: med,
        ramadanSlots: ['iftar', 'suhoor'],
        ramadanGuidance:
          'DOCTOR REVIEW REQUIRED (IDF-DAR): Basal and mealtime insulin doses typically need reduction/redistribution between Iftar and Suhoor. Check blood sugar during fasting and break fast immediately if glucose < 3.9 mmol/L (70 mg/dL).',
        requiresDoctorReview: true,
        riskTag: 'Hypoglycemia Risk · Adjust with MD',
      };
    }

    // 4. Sulfonylureas (Gliclazide, Glimepiride, Glibenclamide) -> Shift to Iftar + Doctor Review
    if (cls === 'sulfonylurea') {
      doctorReviewCount++;
      hypoglycemiaWarningNeeded = true;
      const isGlibenclamide = genericLower.includes('glibenclamide');
      return {
        medication: med,
        ramadanSlots: dailyCount >= 2 ? ['iftar', 'suhoor'] : ['iftar'],
        ramadanGuidance: isGlibenclamide
          ? 'HIGH HYPOGLYCEMIA RISK (IDF-DAR): Glibenclamide carries high daytime low-blood-sugar risk during Ramadan — ask your doctor to switch or adjust dose before fasting.'
          : 'Shift once-daily dose to Iftar (break-fast meal). If taken twice daily, ask your doctor about reducing the pre-dawn Suhoor dose to prevent daytime hypoglycemia.',
        requiresDoctorReview: true,
        riskTag: isGlibenclamide ? 'High Hypoglycemia Risk' : 'Shift to Iftar · MD Check',
      };
    }

    // 5. Metformin (Biguanide)
    if (cls === 'biguanide') {
      if (dailyCount >= 3) {
        doctorReviewCount++;
        return {
          medication: med,
          ramadanSlots: ['iftar', 'suhoor'],
          ramadanGuidance:
            '3× daily Metformin is commonly redistributed per IDF-DAR as two-thirds at Iftar and one-third at Suhoor with meals (or switched to XR at Iftar) — confirm with your doctor.',
          requiresDoctorReview: true,
          riskTag: 'Redistribute 2/3 Iftar · 1/3 Suhoor',
        };
      }
      if (dailyCount === 2) {
        return {
          medication: med,
          ramadanSlots: ['iftar', 'suhoor'],
          ramadanGuidance: 'Take one dose with Iftar and one dose with Suhoor (always with food to prevent stomach upset).',
          requiresDoctorReview: false,
        };
      }
      return {
        medication: med,
        ramadanSlots: ['iftar'],
        ramadanGuidance: 'Take once daily with your Iftar meal (or main evening meal).',
        requiresDoctorReview: false,
      };
    }

    // 6. Loop & Thiazide Diuretics -> Move to Iftar / early evening to avoid daytime dehydration
    if (cls === 'loop_diuretic' || cls === 'thiazide_diuretic') {
      hydrationReminderNeeded = true;
      doctorReviewCount++;
      return {
        medication: med,
        ramadanSlots: ['iftar'],
        ramadanGuidance:
          'Shift morning water pill to Iftar (avoid taking right before sleep or Suhoor) and drink plenty of water between Iftar and Suhoor. Confirm dose with your doctor in UAE heat to avoid dehydration or kidney strain.',
        requiresDoctorReview: true,
        riskTag: 'Dehydration Watch · Shift to Iftar',
      };
    }

    // 7. SGLT2 Inhibitors (Empagliflozin, Dapagliflozin) -> Iftar + Hydration Watch
    if (cls === 'sglt2_inhibitor') {
      hydrationReminderNeeded = true;
      return {
        medication: med,
        ramadanSlots: ['iftar'],
        ramadanGuidance:
          'Take at Iftar and hydrate well between Iftar and Suhoor to prevent dehydration or volume depletion. Do not start a new SGLT2 inhibitor right before Ramadan without physician guidance.',
        requiresDoctorReview: false,
        riskTag: 'Hydration Priority',
      };
    }

    // 8. PPIs (Omeprazole, Esomeprazole, Pantoprazole) -> Before Suhoor or Iftar
    if (cls === 'ppi' || cls === 'ppi_cyp2c19') {
      return {
        medication: med,
        ramadanSlots: dailyCount >= 2 ? ['iftar', 'suhoor'] : ['suhoor'],
        ramadanGuidance:
          dailyCount >= 2
            ? 'Take before Iftar and 30 min before Suhoor.'
            : 'Take 30 minutes before Suhoor (or right at Iftar before your main meal) to protect against daytime fasting acid reflux.',
        requiresDoctorReview: false,
      };
    }

    // 9. Any 3x or 4x Daily Regimen (TID/QID) -> Cannot fit safely into fasting hours without MD adjustment!
    if (dailyCount >= 3) {
      doctorReviewCount++;
      return {
        medication: med,
        ramadanSlots: ['iftar', 'night', 'suhoor'],
        ramadanGuidance: `DOCTOR REVIEW REQUIRED: "${med.frequencyRaw}" requires ${dailyCount} evenly spaced doses per day, which is difficult to space safely during daylight fasting. Ask your doctor if a once- or twice-daily alternative is appropriate.`,
        requiresDoctorReview: true,
        riskTag: `${dailyCount}× Daily · Ask MD for ER Option`,
      };
    }

    // 10. Narrow-therapeutic-index / Lithium -> Hydration + MD Check
    if (cls === 'mood_stabilizer_lithium' || cls === 'anticoagulant_vka') {
      doctorReviewCount++;
      if (cls === 'mood_stabilizer_lithium') hydrationReminderNeeded = true;
      return {
        medication: med,
        ramadanSlots: dailyCount === 2 ? ['iftar', 'suhoor'] : ['night'],
        ramadanGuidance:
          cls === 'mood_stabilizer_lithium'
            ? 'DOCTOR REVIEW REQUIRED: Dehydration during fasting can raise Lithium to toxic levels. Confirm safe fasting and hydration plan with your physician.'
            : 'Take consistently at the same time every night (after Iftar) and keep Vitamin K leafy-green intake steady across Ramadan meals.',
        requiresDoctorReview: true,
        riskTag: cls === 'mood_stabilizer_lithium' ? 'Hydration & Toxicity Watch' : 'Consistent Night Timing',
      };
    }

    // 11. Standard Twice Daily -> Iftar + Suhoor
    if (dailyCount === 2) {
      return {
        medication: med,
        ramadanSlots: ['iftar', 'suhoor'],
        ramadanGuidance: 'Take your morning dose at Suhoor (pre-dawn) and evening dose at Iftar (sunset).',
        requiresDoctorReview: false,
      };
    }

    // 12. Standard Evening / Bedtime Once Daily -> Night / Iftar
    if (med.slots.includes('bedtime')) {
      return {
        medication: med,
        ramadanSlots: ['night'],
        ramadanGuidance: 'Keep at bedtime / late night as usual.',
        requiresDoctorReview: false,
      };
    }
    if (med.slots.includes('evening')) {
      return {
        medication: med,
        ramadanSlots: ['iftar'],
        ramadanGuidance: 'Take with or right after your Iftar meal.',
        requiresDoctorReview: false,
      };
    }

    // 13. Standard Morning / Afternoon Once Daily -> Shift to Iftar (with meal) or Suhoor
    const preferIftar = med.foodRule === 'with_food' || med.foodRule === 'after_food';
    return {
      medication: med,
      ramadanSlots: [preferIftar ? 'iftar' : 'suhoor'],
      ramadanGuidance: preferIftar
        ? 'Shift once-daily dose to your Iftar meal (taken with food).'
        : 'Take at Suhoor (pre-dawn) or Iftar consistently at the same time each day.',
      requiresDoctorReview: false,
    };
  });

  return {
    items,
    doctorReviewCount,
    hydrationReminderNeeded,
    hypoglycemiaWarningNeeded,
  };
}
