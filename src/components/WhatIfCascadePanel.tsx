'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Pill,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import type { VerifiedClinicalEvaluation } from '@/lib/clinical/types';
import { runWhatIfCascade } from '@/lib/clinical/whatIfCascade';

interface WhatIfCascadePanelProps {
  evaluation: VerifiedClinicalEvaluation;
}

const SLIDER_SPECS: Array<{
  canonicalId: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
}> = [
  { canonicalId: 'creatinine', label: 'Serum Creatinine', unit: 'µmol/L', min: 45, max: 350, step: 5, defaultVal: 88 },
  { canonicalId: 'potassium', label: 'Blood Potassium (K+)', unit: 'mmol/L', min: 2.5, max: 7.2, step: 0.1, defaultVal: 4.4 },
  { canonicalId: 'glucose_fasting', label: 'Fasting Glucose', unit: 'mmol/L', min: 2.0, max: 18.0, step: 0.2, defaultVal: 5.5 },
  { canonicalId: 'alt', label: 'Liver ALT', unit: 'U/L', min: 10, max: 260, step: 5, defaultVal: 28 },
];

export function WhatIfCascadePanel({ evaluation }: WhatIfCascadePanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, number>>({});

  const activeOverridesCount = Object.keys(overrides).length;

  const cascade = useMemo(() => {
    if (activeOverridesCount === 0) return null;
    return runWhatIfCascade(evaluation, overrides);
  }, [evaluation, overrides, activeOverridesCount]);

  // Show simulator whenever report has medications or renal/electrolyte labs
  if (evaluation.medications.length === 0 && evaluation.biomarkers.length === 0) {
    return null;
  }

  const getCurrentVal = (canonicalId: string, fallback: number) => {
    if (overrides[canonicalId] !== undefined) return overrides[canonicalId];
    const found = evaluation.biomarkers.find((b) => b.canonicalId === canonicalId);
    return found ? found.siValue : fallback;
  };

  const applyPreset = (next: Record<string, number>) => {
    setIsOpen(true);
    setOverrides(next);
  };

  return (
    <section
      aria-labelledby="cascade-simulator-heading"
      className="no-print overflow-hidden rounded-2xl border border-[#DCE5E2] bg-white shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE5] bg-[#FCFBF9] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2F7F5] text-[#0D5C56]">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 id="cascade-simulator-heading" className="text-sm font-bold text-[#18181B]">
              Connected Lab → Medication Cascade Simulator
            </h2>
            <p className="text-[11px] text-[#57534E]">
              Drag Creatinine, Potassium, Glucose, or ALT to watch CKD-EPI 2021 eGFR and active drug guardrails react live (&lt;2ms, Non-LLM).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyPreset({ creatinine: 245, potassium: 6.3 })}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-50 px-2.5 text-[11px] font-bold text-rose-900 ring-1 ring-rose-200 transition hover:bg-rose-100"
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Simulate Renal Drop + High K+</span>
          </button>
          <button
            type="button"
            onClick={() => applyPreset({ creatinine: 78, potassium: 4.3, glucose_fasting: 5.2 })}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-900 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Simulate Recovery</span>
          </button>
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((v) => !v)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DDD8CE] bg-white px-3 text-xs font-semibold text-[#18181B] hover:border-[#0D5C56] hover:text-[#0D5C56]"
          >
            <span>{isOpen ? 'Hide Sliders' : 'Open Sliders'}</span>
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="space-y-4 p-5">
          {/* Clinical Safety Ribbon preventing confusion with printed labs */}
          {cascade && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-950">
              <div className="flex items-center gap-2 font-semibold">
                <Activity className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                <span>
                  SIMULATION ACTIVE (Not Your Printed Lab) · Re-evaluated deterministically in{' '}
                  <strong className="tabular-nums">{cascade.latencyMs} ms</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOverrides({})}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-bold text-indigo-900 ring-1 ring-indigo-200 hover:bg-indigo-100"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset to Printed Labs</span>
              </button>
            </div>
          )}

          {/* Sliders Grid */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SLIDER_SPECS.map((spec) => {
              const val = getCurrentVal(spec.canonicalId, spec.defaultVal);
              const isModified = overrides[spec.canonicalId] !== undefined;
              return (
                <div
                  key={spec.canonicalId}
                  className={`rounded-xl border p-3 ${
                    isModified ? 'border-[#0D5C56] bg-[#F2F7F5]/60' : 'border-[#E7E3DA] bg-[#FAF9F6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <label htmlFor={`cascade-${spec.canonicalId}`} className="font-semibold text-[#18181B]">
                      {spec.label}
                    </label>
                    <span className="font-extrabold text-[#0D5C56] tabular-nums">
                      {val} {spec.unit}
                    </span>
                  </div>
                  <input
                    id={`cascade-${spec.canonicalId}`}
                    type="range"
                    min={spec.min}
                    max={spec.max}
                    step={spec.step}
                    value={Math.max(spec.min, Math.min(spec.max, val))}
                    onChange={(e) =>
                      setOverrides((prev) => ({
                        ...prev,
                        [spec.canonicalId]: Number(e.target.value),
                      }))
                    }
                    className="mt-2 w-full accent-[#0D5C56]"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-[#78716C] tabular-nums">
                    <span>{spec.min}</span>
                    <span>{spec.max}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Cross-Domain Cascade Visualization */}
          {cascade && (
            <div className="grid gap-4 lg:grid-cols-12">
              {/* Kidney eGFR + Overall Risk Shift */}
              <div className="space-y-2.5 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] p-4 lg:col-span-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                  Live Physiological Shift
                </p>
                <div className="flex items-center gap-2 text-sm font-bold">
                  <span className="rounded-lg bg-white px-2.5 py-1 text-xs uppercase ring-1 ring-[#E7E3DA]">
                    {cascade.riskBefore}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#0D5C56]" aria-hidden="true" />
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs uppercase ${
                      cascade.riskAfter === 'urgent'
                        ? 'bg-rose-700 text-white'
                        : cascade.riskAfter === 'attention'
                          ? 'bg-amber-100 text-amber-950'
                          : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {cascade.riskAfter}
                  </span>
                </div>

                {cascade.egfrAfter !== undefined && (
                  <div className="rounded-lg bg-white p-2.5 text-xs ring-1 ring-[#E7E3DA]">
                    <p className="text-[10px] font-bold uppercase text-[#57534E]">
                      CKD-EPI 2021 Auto-eGFR
                    </p>
                    <p className="mt-0.5 text-base font-extrabold text-[#18181B] tabular-nums">
                      {cascade.egfrBefore !== undefined ? `${cascade.egfrBefore} → ` : ''}
                      <span className={cascade.egfrAfter < 30 ? 'text-rose-700' : 'text-[#0D5C56]'}>
                        {cascade.egfrAfter} mL/min/1.73m²
                      </span>
                    </p>
                  </div>
                )}

                <p className="text-[11px] text-[#57534E]">
                  <strong>{cascade.newlyTriggeredAlerts.length}</strong> newly armed alert(s) ·{' '}
                  <strong>{cascade.resolvedAlerts.length}</strong> resolved alert(s)
                </p>
              </div>

              {/* Active Prescriptions Reacting Live */}
              <div className="space-y-2.5 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] p-4 lg:col-span-8">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                  Cross-Domain Medication &amp; Alert Cascade
                </p>

                {cascade.medTransitions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {cascade.medTransitions.map((mt) => (
                      <div
                        key={mt.medId}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                          mt.afterFlagged
                            ? 'border-rose-300 bg-rose-50 text-rose-950'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        }`}
                      >
                        <Pill className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <div>
                          <p className="font-bold">
                            {mt.brandName}{' '}
                            <span className="font-normal opacity-75">({mt.genericName})</span>
                          </p>
                          <p className="text-[10px] font-semibold">
                            {mt.afterFlagged
                              ? mt.afterSummary || 'Safety Hold Triggered'
                              : mt.direction === 'cleared'
                                ? 'Cleared at simulated lab level'
                                : 'No lab-drug hold triggered'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {cascade.newlyTriggeredAlerts.length > 0 ? (
                  <ul className="space-y-1.5">
                    {cascade.newlyTriggeredAlerts.slice(0, 4).map((a) => (
                      <li
                        key={a.id}
                        className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-950 ring-1 ring-rose-200"
                      >
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
                        <div>
                          <span className="font-extrabold">[{a.ruleId}]</span>{' '}
                          <span className="font-semibold">{a.title}</span>
                          {a.emergencyNumber === '998' && (
                            <span className="ms-1.5 rounded bg-rose-700 px-1.5 py-0.5 text-[10px] font-black text-white">
                              UAE 998
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                    <AlertTriangle className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>No additional critical drug or panic alerts triggered at these simulated values.</span>
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
