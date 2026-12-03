'use client';

import React, { useMemo } from 'react';
import { buildRamadanSchedule, type RamadanSlot } from '@/lib/clinical/ramadan';
import type {
  MedicationExplanation,
  SupportedLanguage,
  VerifiedClinicalEvaluation,
} from '@/lib/clinical/types';
import { LANGUAGE_MAP, UI_STRINGS } from '@/lib/i18n/uiStrings';

interface FridgeTimetablePrintSheetProps {
  evaluation: VerifiedClinicalEvaluation;
  explanations: Record<string, MedicationExplanation>;
  language: SupportedLanguage;
  ramadanMode: boolean;
  memberName?: string;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Dedicated 1-Page Large-Print Bilingual "Fridge Magnet" Medication Checklist.
 * Designed for elderly parents & UAE caregivers to print and stick on the kitchen fridge,
 * complete with 7-day physical pen check-boxes, 4-hour separation warnings, Once-Weekly isolation,
 * and UAE 998 emergency footer.
 */
export function FridgeTimetablePrintSheet({
  evaluation,
  explanations,
  language,
  ramadanMode,
  memberName,
}: FridgeTimetablePrintSheetProps) {
  const t = UI_STRINGS[language];
  const langMeta = LANGUAGE_MAP[language];
  const ramadanPlan = useMemo(
    () => buildRamadanSchedule(evaluation.medications),
    [evaluation.medications],
  );

  const nonDailyMeds = evaluation.medications.filter(
    (m) => m.slots.includes('weekly') || m.slots.includes('as_needed'),
  );
  const timingAlerts = evaluation.alerts.filter(
    (a) => a.category === 'timing_conflict' || a.severity === 'critical',
  );

  return (
    <div className="hidden print:block space-y-4 text-slate-950">
      {/* Large-Print Fridge Header */}
      <div className="flex items-start justify-between border-b-4 border-teal-900 pb-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-teal-800">
            ShifaClear · Bilingual Kitchen Fridge Medication Schedule
          </p>
          <h2 className="mt-0.5 text-2xl font-black text-slate-950">
            {memberName ? `${memberName} — ` : ''}
            {ramadanMode ? 'Ramadan Fasting Timetable (Iftar ↔ Suhoor)' : 'Daily Medication Timetable'}
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-slate-700">
            Patient: {evaluation.patientContext.sex === 'female' ? 'Female' : 'Male'},{' '}
            {evaluation.patientContext.ageLabel || `${evaluation.patientContext.age}y`}
            {evaluation.patientContext.allergies && evaluation.patientContext.allergies.length > 0
              ? ` • ALLERGIES: ${evaluation.patientContext.allergies.join(', ').toUpperCase()}`
              : ''}
          </p>
        </div>
        <div className="rounded-lg border-2 border-rose-700 bg-rose-50 px-3 py-1.5 text-end">
          <p className="text-[10px] font-extrabold uppercase text-rose-800">UAE Emergency</p>
          <p className="text-xl font-black text-rose-800">Call 998</p>
        </div>
      </div>

      {/* Key Safety / 4-Hour Split Callout */}
      {timingAlerts.length > 0 && (
        <div className="rounded-xl border-2 border-amber-600 bg-amber-50 p-3 text-xs">
          <p className="font-black uppercase tracking-wide text-amber-950">
            Important Safety &amp; Timing Rules (Check Before Taking)
          </p>
          <ul className="mt-1 list-disc space-y-0.5 ps-5 font-semibold text-slate-900">
            {timingAlerts.slice(0, 3).map((a) => (
              <li key={a.id}>
                {a.title} — {a.recommendedAction}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Main Daily / Ramadan Schedule Blocks with 7-Day Pen Checkboxes */}
      {ramadanMode ? (
        <div className="space-y-3">
          {(
            [
              { key: 'iftar' as RamadanSlot, title: 'IFTAR (Sunset Break-Fast · ~18:15–19:00)' },
              { key: 'night' as RamadanSlot, title: 'LATE NIGHT (3–4h Post-Iftar · ~22:00–23:30)' },
              { key: 'suhoor' as RamadanSlot, title: 'SUHOOR (Pre-Dawn Meal · ~03:45–04:45)' },
            ] as const
          ).map((slot) => {
            const items = ramadanPlan.items.filter((i) => i.ramadanSlots.includes(slot.key));
            if (items.length === 0) return null;
            return (
              <div key={slot.key} className="rounded-xl border-2 border-slate-800 p-3">
                <h3 className="border-b border-slate-300 pb-1 text-sm font-black uppercase tracking-wide text-teal-900">
                  {slot.title}
                </h3>
                <table className="mt-2 w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-1 text-start">Medicine &amp; Dose</th>
                      <th className="py-1 text-start">Ramadan Timing Note</th>
                      {WEEK_DAYS.map((d) => (
                        <th key={d} className="w-8 py-1 text-center font-bold">
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it) => (
                      <tr key={`fridge-ram-${slot.key}-${it.medication.id}`} className="border-b border-slate-200">
                        <td className="py-2 pe-2">
                          <p className="text-sm font-black">{it.medication.brandName}</p>
                          <p className="text-[11px] font-semibold text-teal-900">
                            {it.medication.genericName} · {it.medication.dose}
                          </p>
                        </td>
                        <td className="py-2 pe-2 text-[11px] font-medium leading-snug">
                          {it.ramadanGuidance}
                        </td>
                        {WEEK_DAYS.map((d) => (
                          <td key={d} className="py-2 text-center text-base">
                            ☐
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {(
            [
              { key: 'morning', title: `MORNING · ${t.morningSlot} (07:00 – 09:00)` },
              { key: 'afternoon', title: `AFTERNOON · ${t.afternoonSlot} (12:30 – 14:30)` },
              { key: 'evening', title: `EVENING · ${t.eveningSlot} (18:30 – 20:30)` },
              { key: 'bedtime', title: `BEDTIME · ${t.bedtimeSlot} (21:30 – 23:00)` },
            ] as const
          ).map((slot) => {
            const meds = evaluation.medications.filter((m) => m.slots.includes(slot.key));
            if (meds.length === 0) return null;
            return (
              <div key={slot.key} className="rounded-xl border-2 border-slate-800 p-3">
                <h3 className="border-b border-slate-300 pb-1 text-sm font-black uppercase tracking-wide text-teal-900">
                  {slot.title}
                </h3>
                <table className="mt-2 w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-1 text-start">Medicine &amp; Dose</th>
                      <th className="py-1 text-start">
                        Instructions (English{language !== 'en' ? ` / ${langMeta.nativeLabel}` : ''})
                      </th>
                      {WEEK_DAYS.map((d) => (
                        <th key={d} className="w-8 py-1 text-center font-bold">
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {meds.map((med) => {
                      const exp = explanations[med.id];
                      return (
                        <tr key={`fridge-${slot.key}-${med.id}`} className="border-b border-slate-200">
                          <td className="py-2 pe-2">
                            <p className="text-sm font-black">{med.brandName}</p>
                            <p className="text-[11px] font-semibold text-teal-900">
                              {med.genericName} · {med.dose}
                            </p>
                          </td>
                          <td className="py-2 pe-2 text-[11px] font-medium leading-snug">
                            <p>{med.timingInstruction}</p>
                            {language !== 'en' && exp?.howToTake && (
                              <p dir={langMeta.dir} lang={langMeta.code} className="mt-0.5 font-bold text-slate-800">
                                {exp.howToTake}
                              </p>
                            )}
                          </td>
                          {WEEK_DAYS.map((d) => (
                            <td key={d} className="py-2 text-center text-base">
                              ☐
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}

      {/* Isolated Non-Daily Box (Once Weekly / As Needed) */}
      {nonDailyMeds.length > 0 && (
        <div className="rounded-xl border-2 border-purple-900 bg-purple-50 p-3 text-xs">
          <h3 className="text-sm font-black uppercase text-purple-950">
            ONCE WEEKLY / AS NEEDED ONLY — DO NOT TAKE DAILY
          </h3>
          <ul className="mt-1.5 space-y-1">
            {nonDailyMeds.map((med) => (
              <li key={`fridge-nd-${med.id}`} className="font-bold">
                • {med.brandName} ({med.genericName} {med.dose}) — {med.frequencyRaw}: {med.timingInstruction}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="border-t border-slate-300 pt-2 text-[10px] font-semibold text-slate-600">
        MD-validated educational schedule generated by ShifaClear (shifa-clear.vercel.app). Never stop or change doses without confirming with your doctor or pharmacist.
      </p>
    </div>
  );
}
