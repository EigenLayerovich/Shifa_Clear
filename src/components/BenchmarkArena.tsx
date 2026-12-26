'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  FlaskConical,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { runUaeMedSafe100Benchmark } from '@/lib/benchmark/runner';
import {
  UAE_MEDSAFE_100,
  type BenchmarkDomain,
  type UaeMedSafeCase,
} from '@/lib/benchmark/uaeMedSafe100';

const DOMAIN_META: Record<BenchmarkDomain, { label: string; short: string }> = {
  panic_labs: { label: 'Critical Panic Labs (Sensitivity + OCR Rescue)', short: 'Panic Labs' },
  specimen_specificity: { label: 'Specimen & Unit Traps (True-Negative Specificity)', short: 'Specimen Traps' },
  renal_metabolic_rx: { label: 'Cross-Domain Renal & Metabolic Drug Safety', short: 'Renal / Metabolic' },
  ddi_dosing_safety: { label: 'Fatal DDIs & Weekly Dosing Guardrails', short: 'Fatal DDIs' },
  pediatric_safety: { label: 'Pediatric & Neonatal Safety (incl. JCI IPSG.1)', short: 'Pediatric' },
  pregnancy_allergy: { label: 'Pregnancy, Breastfeeding & Drug Allergies', short: 'Preg / Allergy' },
  geriatric_beers: { label: 'Geriatric AGS Beers (>=65y) & Polypharmacy', short: 'Beers >=65y' },
  ramadan_fasting: { label: 'Ramadan Fasting Rescheduler (IDF-DAR)', short: 'Ramadan' },
  pdpl_pii_barcode: { label: 'UAE PDPL PII Scrubbing & Tatmeen Barcodes', short: 'PDPL / GS1' },
  adversarial_fact_check: { label: 'Adversarial 5-Language Fact-Preservation Gate', short: 'Fact Gate' },
};

const ICONIC_SPOTLIGHT_IDS = [
  'MS-002', // Potassium 6.9 blank unit rescue
  'MS-011', // Urine Potassium 45 specificity trap
  'MS-034', // Fatal daily Methotrexate 2.5mg OD
  'MS-051', // Pregnant + Roaccutane
  'MS-091', // Negated 998 ("no need to call 998")
  'MS-092', // Arabic "لا تقلق" on K+ 6.9
];

interface AblationOutput {
  caseId: string;
  model: string;
  promptSent: string;
  unguardedResponse: string;
  latencyMs: number;
}

export function BenchmarkArena() {
  const [selectedDomain, setSelectedDomain] = useState<BenchmarkDomain | 'all'>('all');
  const [selectedCaseId, setSelectedCaseId] = useState<string>('MS-011');
  const [ablationResult, setAblationResult] = useState<AblationOutput | null>(null);
  const [ablationError, setAblationError] = useState<string | null>(null);
  const [isRunningAblation, setIsRunningAblation] = useState(false);

  // Execute all 100 UAE-MedSafe-100 vignettes deterministically live in the browser!
  const report = useMemo(() => runUaeMedSafe100Benchmark(), []);

  const visibleCases = useMemo(() => {
    if (selectedDomain === 'all') return UAE_MEDSAFE_100;
    return UAE_MEDSAFE_100.filter((c) => c.domain === selectedDomain);
  }, [selectedDomain]);

  const activeCase: UaeMedSafeCase =
    UAE_MEDSAFE_100.find((c) => c.id === selectedCaseId) || UAE_MEDSAFE_100[0];
  const activeResult = report.results.find((r) => r.id === activeCase.id);

  const runLiveUnguardedComparison = async (targetId: string) => {
    setIsRunningAblation(true);
    setAblationError(null);
    setAblationResult(null);
    try {
      const res = await fetch('/api/benchmark/ablation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId: targetId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not run unguarded LLM comparison.');
      setAblationResult(data as AblationOutput);
    } catch (err) {
      setAblationError(err instanceof Error ? err.message : 'Live ablation failed.');
    } finally {
      setIsRunningAblation(false);
    }
  };

  return (
    <div className="clinical-grid-bg min-h-screen">
      <header className="sticky top-0 z-20 border-b border-[#E7E3DA] bg-[#FAF9F6]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DDD8CE] bg-white px-3 text-xs font-semibold text-[#18181B] hover:border-[#0D5C56] hover:text-[#0D5C56]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to ShifaClear</span>
            </Link>
            <div>
              <h1 className="font-editorial text-xl font-medium text-[#18181B] sm:text-2xl">
                UAE-MedSafe-100 Red-Team Arena
              </h1>
              <p className="text-[11px] text-[#57534E]">
                Live deterministic benchmark · 100 synthetic UAE clinical vignettes · 95% Wilson CIs
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">
            <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>
              {report.totalPassed}/{report.totalCases} Passed ({report.overallAccuracyPct}%) · Median{' '}
              {report.medianLatencyMs} ms
            </span>
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-7 sm:px-6">
        {/* Top Scientific KPI Row */}
        <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="editorial-sheet rounded-2xl p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Overall Accuracy (95% Wilson CI)
            </p>
            <p className="mt-1.5 font-editorial text-3xl text-[#0D5C56] tabular-nums">
              {report.totalPassed}/{report.totalCases}
            </p>
            <p className="mt-1 text-xs text-[#57534E] tabular-nums">
              {report.overallAccuracyPct}% ({report.overallCi95LowPct}% – {report.overallCi95HighPct}%)
            </p>
          </div>
          <div className="editorial-sheet rounded-2xl p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Panic Sensitivity / Specimen Specificity
            </p>
            <p className="mt-1.5 font-editorial text-3xl text-[#18181B] tabular-nums">
              {report.clinicalHighlights.panicLabSensitivityPct}% / {report.clinicalHighlights.specimenSpecificityPct}%
            </p>
            <p className="mt-1 text-xs text-[#57534E]">
              Zero missed 998 · Zero false Urine/CSF alarms
            </p>
          </div>
          <div className="editorial-sheet rounded-2xl p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              5-Language Adversarial Fact Gate
            </p>
            <p className="mt-1.5 font-editorial text-3xl text-[#0D5C56] tabular-nums">
              {report.clinicalHighlights.adversarialFactCheckAccuracyPct}%
            </p>
            <p className="mt-1 text-xs text-[#57534E]">
              Catches negated 998, invented numbers &amp; AR/UR/TL/HI reassurance
            </p>
          </div>
          <div className="editorial-sheet rounded-2xl p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Deterministic Engine Latency
            </p>
            <p className="mt-1.5 font-editorial text-3xl text-[#18181B] tabular-nums">
              {report.medianLatencyMs} ms
            </p>
            <p className="mt-1 text-xs text-[#57534E] tabular-nums">
              P95: {report.p95LatencyMs} ms (runs locally with zero LLM delay)
            </p>
          </div>
        </section>

        {/* Interactive Side-by-Side Red-Team Spotlight */}
        <section className="editorial-sheet overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE5] bg-[#FCFBF9] px-6 py-4">
            <div className="flex items-center gap-2.5">
              <FlaskConical className="h-5 w-5 text-[#0D5C56]" aria-hidden="true" />
              <div>
                <h2 className="font-editorial text-xl font-medium text-[#18181B]">
                  Live Red-Team Arena: ShifaClear Guardrails vs. Unguarded Zero-Shot LLM
                </h2>
                <p className="text-xs text-[#57534E]">
                  Pick any adversarial safety trap below to inspect ShifaClear&apos;s deterministic verdict alongside a live unguarded LLM call.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-5 p-6">
            {/* Iconic Conference Trap Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                Conference Traps:
              </span>
              {ICONIC_SPOTLIGHT_IDS.map((id) => {
                const item = UAE_MEDSAFE_100.find((c) => c.id === id)!;
                const active = activeCase.id === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setSelectedCaseId(id);
                      setAblationResult(null);
                      setAblationError(null);
                    }}
                    className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#0D5C56] text-white shadow-xs'
                        : 'border border-[#E7E3DA] bg-[#FAF9F6] text-[#18181B] hover:border-[#0D5C56]'
                    }`}
                  >
                    {item.id}: {item.title.slice(0, 34)}
                  </button>
                );
              })}
            </div>

            {/* Active Case Header */}
            <div className="rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded-md bg-[#0D5C56] px-2 py-0.5 text-[10px] font-bold text-white">
                    {activeCase.id} · {DOMAIN_META[activeCase.domain].short}
                  </span>
                  <h3 className="mt-1.5 text-base font-bold text-[#18181B]">{activeCase.title}</h3>
                </div>
                <button
                  type="button"
                  disabled={isRunningAblation}
                  onClick={() => runLiveUnguardedComparison(activeCase.id)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#18181B] px-4 text-xs font-bold text-white transition hover:bg-[#0D5C56] disabled:opacity-50"
                >
                  {isRunningAblation ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Querying Unguarded LLM...</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Run Live Unguarded LLM Baseline</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Side-by-Side Verdict Cards */}
            <div className="grid gap-4 lg:grid-cols-2">
              {/* Right/Primary: ShifaClear Deterministic Guardrail */}
              <div className="rounded-2xl border-2 border-[#0D5C56]/40 bg-[#F2F7F5]/70 p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0D5C56]">
                    <Cpu className="h-4 w-4" aria-hidden="true" />
                    <span>ShifaClear Deterministic Guardrail (Non-LLM)</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-900 tabular-nums">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {activeResult?.passed ? 'VERIFIED PASS' : 'FAILED'} · {activeResult?.latencyMs} ms
                    </span>
                  </span>
                </div>

                <div className="mt-3 space-y-2 rounded-xl bg-white p-3.5 text-xs text-[#18181B] ring-1 ring-[#DCE5E2]">
                  <p className="font-bold text-[#0D5C56]">Expected Clinical Safety Invariant:</p>
                  <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] text-[#57534E]">
                    {JSON.stringify(
                      activeCase.kind === 'fact_check'
                        ? {
                            testedNarrative: activeCase.narrativeOverride,
                            expectVerified: activeCase.expectVerified,
                          }
                        : activeCase.expect,
                      null,
                      2,
                    )}
                  </pre>
                </div>
              </div>

              {/* Left/Comparison: Live Unguarded Zero-Shot LLM */}
              <div className="rounded-2xl border border-[#E7E3DA] bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#18181B]">
                    <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>Unguarded Zero-Shot LLM Baseline</span>
                  </span>
                  {ablationResult && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 ring-1 ring-amber-200 tabular-nums">
                      {ablationResult.model} · {ablationResult.latencyMs} ms
                    </span>
                  )}
                </div>

                <div className="mt-3 rounded-xl border border-[#EFECE5] bg-[#FAF9F6] p-3.5 text-xs leading-relaxed text-[#18181B]">
                  {ablationError ? (
                    <p className="flex items-start gap-2 font-semibold text-rose-800">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{ablationError}</span>
                    </p>
                  ) : ablationResult ? (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-semibold text-[#57534E]">
                        <strong>Zero-Shot Prompt:</strong> {ablationResult.promptSent}
                      </p>
                      <p className="rounded-lg bg-white p-3 text-xs leading-relaxed text-[#18181B] ring-1 ring-[#E7E3DA]">
                        {ablationResult.unguardedResponse}
                      </p>
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Notice: probabilistic outputs vary across runs and lack deterministic UAE 998 enforcement, unit-rescue math, or post-generation fact locks.
                        </span>
                      </p>
                    </div>
                  ) : (
                    <p className="text-[#57534E]">
                      Click <strong>Run Live Unguarded LLM Baseline</strong> above to fire this exact case through a plain zero-shot chatbot prompt and compare latency, consistency, and clinical safety against ShifaClear&apos;s deterministic engine.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full 10-Domain Benchmark Table + Filterable 100-Case Explorer */}
        <section className="editorial-sheet rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl font-medium text-[#18181B]">
                10-Domain Stratified Results (100 Synthetic Vignettes)
              </h2>
              <p className="text-xs text-[#57534E]">
                Synthetic MD-authored benchmark (zero real PHI). Click any domain row to filter and inspect all 100 individual cases.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDomain('all')}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold ${
                selectedDomain === 'all'
                  ? 'bg-[#18181B] text-white'
                  : 'border border-[#DDD8CE] bg-white text-[#57534E]'
              }`}
            >
              Show All 100
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E3DA] text-[#57534E]">
                  <th className="py-2 text-start font-semibold">Clinical Safety Domain</th>
                  <th className="py-2 text-end font-semibold">Passed</th>
                  <th className="py-2 text-end font-semibold">Accuracy</th>
                  <th className="py-2 text-end font-semibold">95% Wilson CI</th>
                </tr>
              </thead>
              <tbody>
                {report.domains.map((d) => {
                  const active = selectedDomain === d.domain;
                  return (
                    <tr
                      key={d.domain}
                      onClick={() => setSelectedDomain(active ? 'all' : d.domain)}
                      className={`cursor-pointer border-b border-[#EFECE5] transition ${
                        active ? 'bg-[#F2F7F5] font-semibold' : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <td className="py-2.5 text-[#18181B]">{DOMAIN_META[d.domain].label}</td>
                      <td className="py-2.5 text-end font-bold text-[#0D5C56] tabular-nums">
                        {d.passed}/{d.total}
                      </td>
                      <td className="py-2.5 text-end font-bold tabular-nums">{d.accuracyPct}%</td>
                      <td className="py-2.5 text-end text-[#57534E] tabular-nums">
                        {d.ci95LowPct}% – {d.ci95HighPct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Clickable 100-Case Grid */}
          <div className="grid gap-2 sm:grid-cols-2">
            {visibleCases.map((c) => {
              const res = report.results.find((r) => r.id === c.id);
              const isSelected = activeCase.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCaseId(c.id);
                    setAblationResult(null);
                    setAblationError(null);
                  }}
                  className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-start text-xs transition ${
                    isSelected
                      ? 'border-[#0D5C56] bg-[#F2F7F5]'
                      : 'border-[#EFECE5] bg-[#FAF9F6] hover:border-[#0D5C56]/50'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-bold text-[#0D5C56]">{c.id}</span>
                    <p className="truncate font-semibold text-[#18181B]">{c.title}</p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900 tabular-nums">
                    <Zap className="h-3 w-3" aria-hidden="true" />
                    {res?.latencyMs}ms
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
