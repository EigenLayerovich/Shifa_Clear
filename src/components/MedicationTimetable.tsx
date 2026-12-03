'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CloudSun,
  Droplets,
  Moon,
  MoonStar,
  Pill,
  Printer,
  ShieldAlert,
  Sun,
  Sunset,
  Utensils,
  Volume2,
} from 'lucide-react';
import { buildRamadanSchedule, type RamadanSlot } from '@/lib/clinical/ramadan';
import type {
  EvaluatedMedication,
  MedicationExplanation,
  SupportedLanguage,
} from '@/lib/clinical/types';
import { UI_STRINGS } from '@/lib/i18n/uiStrings';

interface MedicationTimetableProps {
  medications: EvaluatedMedication[];
  explanations: Record<string, MedicationExplanation>;
  language: SupportedLanguage;
  elderMode: boolean;
  defaultRamadanMode?: boolean;
  onSpeakText: (text: string) => void;
  onPrintFridgeTimetable?: (ramadanMode: boolean) => void;
}

const DAILY_SLOTS: Array<'morning' | 'afternoon' | 'evening' | 'bedtime'> = [
  'morning',
  'afternoon',
  'evening',
  'bedtime',
];

export function MedicationTimetable({
  medications,
  explanations,
  language,
  elderMode,
  defaultRamadanMode = false,
  onSpeakText,
  onPrintFridgeTimetable,
}: MedicationTimetableProps) {
  const [ramadanMode, setRamadanMode] = useState(defaultRamadanMode);
  const ramadanPlan = useMemo(() => buildRamadanSchedule(medications), [medications]);

  if (medications.length === 0) return null;
  const t = UI_STRINGS[language];

  const slotMeta: Record<
    'morning' | 'afternoon' | 'evening' | 'bedtime',
    { label: string; timeHint: string; bg: string; iconColor: string; Icon: typeof Sun }
  > = {
    morning: {
      label: t.morningSlot,
      timeHint: '07:00 – 09:00',
      bg: 'bg-amber-50 border-amber-200',
      iconColor: 'text-amber-600 bg-amber-100',
      Icon: Sun,
    },
    afternoon: {
      label: t.afternoonSlot,
      timeHint: '12:30 – 14:30',
      bg: 'bg-sky-50 border-sky-200',
      iconColor: 'text-sky-700 bg-sky-100',
      Icon: CloudSun,
    },
    evening: {
      label: t.eveningSlot,
      timeHint: '18:30 – 20:30',
      bg: 'bg-orange-50 border-orange-200',
      iconColor: 'text-orange-700 bg-orange-100',
      Icon: Sunset,
    },
    bedtime: {
      label: t.bedtimeSlot,
      timeHint: '21:30 – 23:00',
      bg: 'bg-indigo-50 border-indigo-200',
      iconColor: 'text-indigo-700 bg-indigo-100',
      Icon: Moon,
    },
  };

  return (
    <section aria-labelledby="medications-heading" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Pill className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h2 id="medications-heading" className="text-lg font-extrabold text-slate-900 sm:text-xl">
            {t.medicationsHeading}
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
            {medications.length}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Deterministic Ramadan Suhoor <-> Iftar Schedule Switcher */}
          <div
            role="group"
            aria-label="Medication schedule mode"
            className="no-print inline-flex rounded-xl border border-[#DDD8CE] bg-[#F3F1EC] p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              aria-pressed={!ramadanMode}
              onClick={() => setRamadanMode(false)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 transition ${
                !ramadanMode
                  ? 'bg-[#18181B] text-[#FAF9F6] shadow-2xs'
                  : 'text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Standard Day</span>
            </button>
            <button
              type="button"
              aria-pressed={ramadanMode}
              onClick={() => setRamadanMode(true)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 transition ${
                ramadanMode
                  ? 'bg-[#0D5C56] text-white shadow-2xs'
                  : 'text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              <MoonStar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ramadan Fasting</span>
            </button>
          </div>
          {onPrintFridgeTimetable && (
            <button
              type="button"
              onClick={() => onPrintFridgeTimetable(ramadanMode)}
              className="no-print inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DDD8CE] bg-white px-3 text-xs font-semibold text-[#18181B] shadow-2xs transition hover:border-[#0D5C56] hover:text-[#0D5C56]"
            >
              <Printer className="h-3.5 w-3.5 text-[#0D5C56]" aria-hidden="true" />
              <span>Print Fridge Timetable</span>
            </button>
          )}
          {elderMode && (
            <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold text-teal-900">
              Grandparent / Caregiver Large-Print Schedule Active
            </span>
          )}
        </div>
      </div>

      {ramadanMode ? (
        <div className="space-y-4">
          {/* Ramadan IDF-DAR Deterministic Guidance Banner */}
          <div className="rounded-2xl border border-[#C6DDD7] bg-[#F2F7F5] p-4 text-xs text-[#18181B]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[#0D5C56]">
                <MoonStar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Deterministic Ramadan Rescheduler (IDF-DAR Guidelines · Non-LLM)</span>
              </div>
              {ramadanPlan.doctorReviewCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{ramadanPlan.doctorReviewCount} Med(s) Need Pre-Ramadan Doctor Check</span>
                </span>
              )}
            </div>
            <p className="mt-1.5 leading-relaxed text-[#57534E]">
              Educational timetable mapping your medications between <strong>Iftar (Sunset)</strong>,{' '}
              <strong>Late Night</strong>, and <strong>Suhoor (Pre-Dawn)</strong>. Always confirm Ramadan dose changes with your physician before fasting.
            </p>
            {(ramadanPlan.hydrationReminderNeeded || ramadanPlan.hypoglycemiaWarningNeeded) && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {ramadanPlan.hydrationReminderNeeded && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-sky-100/90 px-2.5 py-1 text-[11px] font-bold text-sky-900">
                    <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hydration priority between Iftar &amp; Suhoor (Diuretic / SGLT2 / Lithium)</span>
                  </span>
                )}
                {ramadanPlan.hypoglycemiaWarningNeeded && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100/90 px-2.5 py-1 text-[11px] font-bold text-rose-900">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Break fast immediately if blood glucose &lt; 3.9 mmol/L (70 mg/dL)</span>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className={`grid gap-4 ${elderMode ? 'grid-cols-1' : 'md:grid-cols-3'}`}>
            {(
              [
                {
                  key: 'iftar' as RamadanSlot,
                  label: 'Iftar (Sunset Break-Fast)',
                  timeHint: '~18:15 – 19:00 UAE',
                  bg: 'bg-amber-50 border-amber-200',
                  iconColor: 'text-amber-700 bg-amber-100',
                  Icon: Sunset,
                },
                {
                  key: 'night' as RamadanSlot,
                  label: 'Late Night (3–4h Post-Iftar)',
                  timeHint: '~22:00 – 23:30 UAE',
                  bg: 'bg-indigo-50 border-indigo-200',
                  iconColor: 'text-indigo-700 bg-indigo-100',
                  Icon: Moon,
                },
                {
                  key: 'suhoor' as RamadanSlot,
                  label: 'Suhoor (Pre-Dawn Meal)',
                  timeHint: '~03:45 – 04:45 UAE',
                  bg: 'bg-teal-50 border-teal-200',
                  iconColor: 'text-teal-700 bg-teal-100',
                  Icon: MoonStar,
                },
              ] as const
            ).map((rSlot) => {
              const slotItems = ramadanPlan.items.filter((it) => it.ramadanSlots.includes(rSlot.key));
              const SlotIcon = rSlot.Icon;
              return (
                <div
                  key={rSlot.key}
                  className={`print-break-avoid rounded-2xl border p-4 ${rSlot.bg}`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${rSlot.iconColor}`}
                      >
                        <SlotIcon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">{rSlot.label}</h3>
                        <p className="text-[11px] font-semibold text-slate-500">{rSlot.timeHint}</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-extrabold text-slate-700">
                      {slotItems.length}
                    </span>
                  </div>

                  {slotItems.length === 0 ? (
                    <p className="rounded-xl bg-white/60 px-3 py-4 text-center text-xs font-medium text-slate-400">
                      —
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {slotItems.map((it) => {
                        const med = it.medication;
                        return (
                          <li
                            key={`ramadan-${rSlot.key}-${med.id}`}
                            className={`elder-card rounded-xl border bg-white p-3.5 shadow-xs ${
                              it.requiresDoctorReview
                                ? 'border-amber-400 ring-1 ring-amber-200'
                                : 'border-slate-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-extrabold text-slate-900 sm:text-base">
                                  {med.brandName}
                                </p>
                                <p className="text-xs font-semibold text-teal-800">
                                  {med.genericName} • {med.dose}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  onSpeakText(
                                    `${med.brandName}, ${med.dose}. Ramadan timing: ${it.ramadanGuidance}`,
                                  )
                                }
                                aria-label={`Read Ramadan instructions for ${med.brandName}`}
                                className="no-print flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100"
                              >
                                <Volume2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                            {it.riskTag && (
                              <div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-900 ring-1 ring-amber-200">
                                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" aria-hidden="true" />
                                <span>{it.riskTag}</span>
                              </div>
                            )}
                            <p className="mt-2 text-xs leading-relaxed text-slate-700">
                              {it.ramadanGuidance}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
      /* 4-Slot Visual Daily Grid */
      <div className={`grid gap-4 ${elderMode ? 'grid-cols-1' : 'md:grid-cols-2 xl:grid-cols-4'}`}>
        {DAILY_SLOTS.map((slot) => {
          const slotMeds = medications.filter((m) => m.slots.includes(slot));
          const meta = slotMeta[slot];
          const SlotIcon = meta.Icon;

          return (
            <div
              key={slot}
              className={`print-break-avoid rounded-2xl border p-4 ${meta.bg}`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${meta.iconColor}`}
                  >
                    <SlotIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">{meta.label}</h3>
                    <p className="text-[11px] font-semibold text-slate-500">{meta.timeHint}</p>
                  </div>
                </div>
                <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-extrabold text-slate-700">
                  {slotMeds.length}
                </span>
              </div>

              {slotMeds.length === 0 ? (
                <p className="rounded-xl bg-white/60 px-3 py-4 text-center text-xs font-medium text-slate-400">
                  —
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {slotMeds.map((med) => {
                    const exp = explanations[med.id];
                    return (
                      <li
                        key={`${slot}-${med.id}`}
                        className={`elder-card rounded-xl border bg-white p-3.5 shadow-xs ${
                          med.hasSafetyFlag ? 'border-amber-400 ring-1 ring-amber-200' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-extrabold text-slate-900 sm:text-base">
                              {med.brandName}
                            </p>
                            <p className="text-xs font-semibold text-teal-800">
                              {med.genericName} • {med.dose}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onSpeakText(
                                `${med.brandName}, ${med.dose}. ${
                                  exp?.howToTake || med.timingInstruction
                                }`,
                              )
                            }
                            aria-label={`Read instructions for ${med.brandName}`}
                            className="no-print flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100"
                          >
                            <Volume2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                          <Utensils className="h-3 w-3 shrink-0 text-slate-500" aria-hidden="true" />
                          <span>{t.foodLabels[med.foodRule] || med.foodRule}</span>
                        </div>

                        {med.hasSafetyFlag && med.safetyFlagSummary && (
                          <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-900 ring-1 ring-amber-200">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                            <span>{med.safetyFlagSummary}</span>
                          </div>
                        )}

                        <p className="mt-2 text-xs leading-relaxed text-slate-700">
                          {exp?.howToTake || med.timingInstruction}
                        </p>
                        {exp?.plainPurpose && (
                          <p className="mt-1 text-[11px] font-medium text-slate-500">
                            {exp.plainPurpose}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      )}

      {/* Dedicated Non-Daily Schedule (Once Weekly / As Needed — NEVER mixed into Daily Morning!) */}
      {medications.some((m) => m.slots.includes('weekly') || m.slots.includes('as_needed')) && (
        <div className="print-break-avoid rounded-2xl border-2 border-purple-200 bg-purple-50 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-purple-900">
              Non-Daily Schedule (Once Weekly / As Needed — DO NOT Take Daily Unless Confirmed)
            </h3>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-purple-900 ring-1 ring-purple-200">
              {medications.filter((m) => m.slots.includes('weekly') || m.slots.includes('as_needed')).length}
            </span>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {medications
              .filter((m) => m.slots.includes('weekly') || m.slots.includes('as_needed'))
              .map((med) => {
                const exp = explanations[med.id];
                const isWeekly = med.slots.includes('weekly');
                return (
                  <li
                    key={`special-${med.id}`}
                    className="elder-card rounded-xl border border-purple-200 bg-white p-3.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-900 ring-1 ring-purple-200">
                          {isWeekly ? 'ONCE WEEKLY ONLY' : 'AS NEEDED (PRN / STAT)'}
                        </span>
                        <p className="mt-1 text-sm font-extrabold text-slate-900 sm:text-base">
                          {med.brandName}
                        </p>
                        <p className="text-xs font-semibold text-teal-800">
                          {med.genericName} • {med.dose} ({med.frequencyRaw})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakText(
                            `${med.brandName}, ${med.dose}. ${exp?.howToTake || med.timingInstruction}`,
                          )
                        }
                        aria-label={`Read instructions for ${med.brandName}`}
                        className="no-print flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-700">
                      {exp?.howToTake || med.timingInstruction}
                    </p>
                  </li>
                );
              })}
          </ul>
        </div>
      )}
    </section>
  );
}
