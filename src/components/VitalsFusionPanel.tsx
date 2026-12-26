'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  HeartPulse,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  Watch,
} from 'lucide-react';
import type { EvaluatedMedication } from '@/lib/clinical/types';
import {
  evaluateVitalsMedicationFusion,
  type HomeVitalsSnapshot,
} from '@/lib/clinical/vitals';

interface VitalsFusionPanelProps {
  medications: EvaluatedMedication[];
}

export function VitalsFusionPanel({ medications }: VitalsFusionPanelProps) {
  const [open, setOpen] = useState(false);
  const [hr, setHr] = useState('');
  const [sbp, setSbp] = useState('');
  const [dbp, setDbp] = useState('');
  const [spo2, setSpo2] = useState('');
  const [weightDelta, setWeightDelta] = useState('');

  const snapshot: HomeVitalsSnapshot = useMemo(
    () => ({
      heartRateBpm: hr ? Number(hr) : undefined,
      systolicBp: sbp ? Number(sbp) : undefined,
      diastolicBp: dbp ? Number(dbp) : undefined,
      spo2Percent: spo2 ? Number(spo2) : undefined,
      weightDeltaKg3Days: weightDelta ? Number(weightDelta) : undefined,
    }),
    [hr, sbp, dbp, spo2, weightDelta],
  );

  const alerts = useMemo(
    () => evaluateVitalsMedicationFusion(snapshot, medications),
    [snapshot, medications],
  );

  const hasAnyVital = Boolean(hr || sbp || dbp || spo2 || weightDelta);

  const resetAll = () => {
    setHr('');
    setSbp('');
    setDbp('');
    setSpo2('');
    setWeightDelta('');
  };

  return (
    <section
      aria-labelledby="vitals-fusion-heading"
      className="no-print overflow-hidden rounded-2xl border border-[#E7E3DA] bg-white shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE5] bg-[#FCFBF9] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2F7F5] text-[#0D5C56]">
            <HeartPulse className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 id="vitals-fusion-heading" className="text-sm font-bold text-[#18181B]">
              Apple Watch &amp; Home Vitals ↔ Medication Safety Fusion
            </h2>
            <p className="text-[11px] text-[#57534E]">
              Cross-check Apple HealthKit / Omron BP cuff / pulse-oximeter readings against active prescriptions (&lt;1ms, Non-LLM).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setHr('44');
              setSbp('84');
              setDbp('52');
              setSpo2('97');
              setWeightDelta('');
            }}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-50 px-2.5 text-[11px] font-bold text-rose-900 ring-1 ring-rose-200 hover:bg-rose-100"
          >
            <Watch className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo: Watch HR 44 + BP 84/52</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setHr('76');
              setSbp('132');
              setDbp('82');
              setSpo2('96');
              setWeightDelta('2.8');
            }}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-50 px-2.5 text-[11px] font-bold text-amber-950 ring-1 ring-amber-200 hover:bg-amber-100"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo: +2.8 kg Fluid Gain</span>
          </button>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex min-h-[34px] items-center rounded-lg border border-[#DDD8CE] bg-white px-3 text-xs font-semibold text-[#18181B] hover:border-[#0D5C56] hover:text-[#0D5C56]"
          >
            {open ? 'Hide Vitals' : 'Enter Home Vitals'}
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="vital-hr" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
                Heart Rate (bpm)
              </label>
              <input
                id="vital-hr"
                type="number"
                value={hr}
                onChange={(e) => setHr(e.target.value)}
                placeholder="e.g. 68"
                className="min-h-[38px] w-full rounded-xl border border-[#DDD8CE] bg-[#FAF9F6] px-3 text-xs font-bold text-[#18181B]"
              />
            </div>
            <div>
              <label htmlFor="vital-sbp" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
                Systolic BP (mmHg)
              </label>
              <input
                id="vital-sbp"
                type="number"
                value={sbp}
                onChange={(e) => setSbp(e.target.value)}
                placeholder="e.g. 124"
                className="min-h-[38px] w-full rounded-xl border border-[#DDD8CE] bg-[#FAF9F6] px-3 text-xs font-bold text-[#18181B]"
              />
            </div>
            <div>
              <label htmlFor="vital-dbp" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
                Diastolic BP (mmHg)
              </label>
              <input
                id="vital-dbp"
                type="number"
                value={dbp}
                onChange={(e) => setDbp(e.target.value)}
                placeholder="e.g. 78"
                className="min-h-[38px] w-full rounded-xl border border-[#DDD8CE] bg-[#FAF9F6] px-3 text-xs font-bold text-[#18181B]"
              />
            </div>
            <div>
              <label htmlFor="vital-spo2" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
                Watch SpO2 (%)
              </label>
              <input
                id="vital-spo2"
                type="number"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                placeholder="e.g. 98"
                className="min-h-[38px] w-full rounded-xl border border-[#DDD8CE] bg-[#FAF9F6] px-3 text-xs font-bold text-[#18181B]"
              />
            </div>
            <div>
              <label htmlFor="vital-wt" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
                3-Day Weight Δ (kg)
              </label>
              <input
                id="vital-wt"
                type="number"
                step="0.1"
                value={weightDelta}
                onChange={(e) => setWeightDelta(e.target.value)}
                placeholder="e.g. +2.5"
                className="min-h-[38px] w-full rounded-xl border border-[#DDD8CE] bg-[#FAF9F6] px-3 text-xs font-bold text-[#18181B]"
              />
            </div>
          </div>

          {hasAnyVital && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#57534E] hover:bg-[#F3F1EC] hover:text-[#18181B]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Vitals</span>
              </button>
            </div>
          )}

          {alerts.length > 0 ? (
            <div className="space-y-2.5">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    alert.severity === 'critical'
                      ? 'border-rose-300 bg-rose-50 text-rose-950'
                      : 'border-amber-300 bg-amber-50 text-amber-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-extrabold">
                      <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        [{alert.ruleId}] {alert.title}
                      </span>
                    </p>
                    {alert.emergencyNumber === '998' && (
                      <a
                        href="tel:998"
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-rose-700 px-3 text-[11px] font-extrabold text-white hover:bg-rose-800"
                      >
                        <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Call 998</span>
                      </a>
                    )}
                  </div>
                  <p className="mt-1 leading-relaxed">{alert.clinicalRationale}</p>
                  <p className="mt-1.5 font-bold">{alert.recommendedAction}</p>
                </div>
              ))}
            </div>
          ) : hasAnyVital ? (
            <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 ring-1 ring-emerald-200">
              Entered vitals show no acute vital-to-medication safety conflicts across your active prescriptions.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
