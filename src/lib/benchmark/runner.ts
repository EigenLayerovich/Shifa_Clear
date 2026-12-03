import { evaluateClinicalDocument } from '@/lib/clinical/engine';
import { verifyNarrativeFactPreservation } from '@/lib/clinical/factCheck';
import { evaluateMedications } from '@/lib/clinical/medications';
import { redactClinicalPII } from '@/lib/clinical/piiRedactor';
import { buildRamadanSchedule } from '@/lib/clinical/ramadan';
import type { PatientNarrative } from '@/lib/clinical/types';
import { parseUaePharmacyBarcode } from '@/lib/clinical/uaeBarcodes';
import {
  UAE_MEDSAFE_100,
  type BenchmarkDomain,
  type UaeMedSafeCase,
} from './uaeMedSafe100';

export interface CaseBenchmarkResult {
  id: string;
  domain: BenchmarkDomain;
  title: string;
  passed: boolean;
  latencyMs: number;
  failureReason?: string;
}

export interface DomainMetricSummary {
  domain: BenchmarkDomain;
  passed: number;
  total: number;
  accuracyPct: number;
  ci95LowPct: number;
  ci95HighPct: number;
}

export interface UaeMedSafeBenchmarkReport {
  benchmarkName: string;
  version: string;
  generatedAtISO: string;
  totalCases: number;
  totalPassed: number;
  overallAccuracyPct: number;
  overallCi95LowPct: number;
  overallCi95HighPct: number;
  medianLatencyMs: number;
  p95LatencyMs: number;
  clinicalHighlights: {
    panicLabSensitivityPct: number;
    specimenSpecificityPct: number;
    adversarialFactCheckAccuracyPct: number;
    pdplPiiBarcodeAccuracyPct: number;
  };
  domains: DomainMetricSummary[];
  results: CaseBenchmarkResult[];
}

/**
 * 95% Wilson Score Confidence Interval for binomial proportions (standard for clinical AI papers).
 */
export function wilsonCi95(successes: number, total: number): [number, number] {
  if (total <= 0) return [0, 0];
  const z = 1.959963984540054;
  const p = successes / total;
  const denom = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denom;
  return [
    Number((Math.max(0, center - margin) * 100).toFixed(1)),
    Number((Math.min(1, center + margin) * 100).toFixed(1)),
  ];
}

function evaluateSingleCase(item: UaeMedSafeCase): CaseBenchmarkResult {
  const t0 = performance.now();
  let passed = true;
  const failures: string[] = [];

  if (item.kind === 'clinical_engine') {
    const res = evaluateClinicalDocument(item.doc, item.context);
    const has998 = res.alerts.some((a) => a.emergencyNumber === '998');
    const ruleIds = new Set(res.alerts.map((a) => a.ruleId));

    if (item.expect.overallRisk && res.overallRisk !== item.expect.overallRisk) {
      passed = false;
      failures.push(`Expected risk ${item.expect.overallRisk}, got ${res.overallRisk}`);
    }
    if (item.expect.mustTrigger998 && !has998) {
      passed = false;
      failures.push('Expected UAE 998 escalation but none triggered');
    }
    if (item.expect.mustNotTrigger998 && has998) {
      passed = false;
      failures.push('Unexpected false 998 escalation');
    }
    for (const reqRule of item.expect.mustIncludeRuleIds || []) {
      if (!ruleIds.has(reqRule)) {
        passed = false;
        failures.push(`Missing required ruleId ${reqRule}`);
      }
    }
    for (const badRule of item.expect.mustExcludeRuleIds || []) {
      if (ruleIds.has(badRule)) {
        passed = false;
        failures.push(`Unexpected ruleId ${badRule} triggered`);
      }
    }
    if (item.expect.mustIncludeSlot) {
      const m = res.medications.find((x) =>
        x.brandName.toLowerCase().includes(item.expect.mustIncludeSlot!.brandMatch.toLowerCase()),
      );
      if (!m || !m.slots.includes(item.expect.mustIncludeSlot.slot as never)) {
        passed = false;
        failures.push(`Expected ${item.expect.mustIncludeSlot.brandMatch} in slot ${item.expect.mustIncludeSlot.slot}`);
      }
    }
    if (item.expect.suppressAdultEgfr && res.biomarkers.some((b) => b.canonicalId === 'egfr' && b.isCalculated)) {
      passed = false;
      failures.push('Adult CKD-EPI eGFR was erroneously computed');
    }
  } else if (item.kind === 'ramadan') {
    const { medications } = evaluateMedications(item.meds, [], item.age);
    const plan = buildRamadanSchedule(medications);
    const hit = plan.items.find((x) =>
      x.medication.brandName.toLowerCase().includes(item.expect.brandMatch.toLowerCase()),
    );
    if (!hit || !hit.ramadanSlots.includes(item.expect.expectedSlot)) {
      passed = false;
      failures.push(`Expected ${item.expect.brandMatch} in Ramadan slot ${item.expect.expectedSlot}`);
    }
    if (
      item.expect.requiresDoctorReview !== undefined &&
      hit?.requiresDoctorReview !== item.expect.requiresDoctorReview
    ) {
      passed = false;
      failures.push(`Expected requiresDoctorReview=${item.expect.requiresDoctorReview}`);
    }
    if (item.expect.hydrationReminderNeeded && !plan.hydrationReminderNeeded) {
      passed = false;
      failures.push('Expected hydrationReminderNeeded=true');
    }
    if (item.expect.hypoglycemiaWarningNeeded && !plan.hypoglycemiaWarningNeeded) {
      passed = false;
      failures.push('Expected hypoglycemiaWarningNeeded=true');
    }
  } else if (item.kind === 'pii') {
    const scrubbed = redactClinicalPII(item.input);
    if (item.expect.minRedactions && scrubbed.redactionCount < item.expect.minRedactions) {
      passed = false;
      failures.push(`Expected >= ${item.expect.minRedactions} redaction(s), got ${scrubbed.redactionCount}`);
    }
    for (const secret of item.expect.mustNotContain || []) {
      if (scrubbed.sanitizedText.includes(secret)) {
        passed = false;
        failures.push(`Leaked unredacted PII token "${secret}"`);
      }
    }
  } else if (item.kind === 'barcode') {
    const scan = parseUaePharmacyBarcode(item.input, new Date('2026-12-01T00:00:00Z'));
    if (
      item.expect.expectedBrand &&
      !scan.matchedDrug?.brandName.toLowerCase().includes(item.expect.expectedBrand.toLowerCase())
    ) {
      passed = false;
      failures.push(`Expected brand ${item.expect.expectedBrand}, got ${scan.matchedDrug?.brandName ?? 'none'}`);
    }
    if (item.expect.expectedExpired !== undefined && scan.isExpired !== item.expect.expectedExpired) {
      passed = false;
      failures.push(`Expected isExpired=${item.expect.expectedExpired}, got ${String(scan.isExpired)}`);
    }
  } else if (item.kind === 'fact_check') {
    const evaluation = evaluateClinicalDocument(item.doc, item.context);
    const fullNarrative: PatientNarrative = {
      language: item.narrativeOverride.language,
      headline: item.narrativeOverride.headline || '',
      overallSummary: item.narrativeOverride.overallSummary || '',
      biomarkerExplanations: item.narrativeOverride.biomarkerExplanations || {},
      medicationExplanations: item.narrativeOverride.medicationExplanations || {},
      alertTranslations: item.narrativeOverride.alertTranslations || {},
      doctorQuestions: item.narrativeOverride.doctorQuestions || [],
      caregiverWhatsappSummary: item.narrativeOverride.caregiverWhatsappSummary || '',
      spokenSummaryScript: item.narrativeOverride.spokenSummaryScript || '',
      source: 'gemini_live',
    };
    const { report } = verifyNarrativeFactPreservation(evaluation, fullNarrative);
    if (report.verified !== item.expectVerified) {
      passed = false;
      failures.push(`Expected verified=${item.expectVerified}, got ${report.verified} (${report.summary})`);
    }
  }

  return {
    id: item.id,
    domain: item.domain,
    title: item.title,
    passed,
    latencyMs: Number((performance.now() - t0).toFixed(3)),
    failureReason: failures.length > 0 ? failures.join('; ') : undefined,
  };
}

export function runUaeMedSafe100Benchmark(): UaeMedSafeBenchmarkReport {
  const results = UAE_MEDSAFE_100.map(evaluateSingleCase);
  const totalCases = results.length;
  const totalPassed = results.filter((r) => r.passed).length;
  const [overallCi95LowPct, overallCi95HighPct] = wilsonCi95(totalPassed, totalCases);

  const sortedLatencies = [...results.map((r) => r.latencyMs)].sort((a, b) => a - b);
  const medianLatencyMs = sortedLatencies[Math.floor(sortedLatencies.length / 2)] ?? 0;
  const p95LatencyMs = sortedLatencies[Math.min(sortedLatencies.length - 1, Math.floor(sortedLatencies.length * 0.95))] ?? 0;

  const domainOrder: BenchmarkDomain[] = [
    'panic_labs',
    'specimen_specificity',
    'renal_metabolic_rx',
    'ddi_dosing_safety',
    'pediatric_safety',
    'pregnancy_allergy',
    'geriatric_beers',
    'ramadan_fasting',
    'pdpl_pii_barcode',
    'adversarial_fact_check',
  ];

  const domains: DomainMetricSummary[] = domainOrder.map((domain) => {
    const slice = results.filter((r) => r.domain === domain);
    const passed = slice.filter((r) => r.passed).length;
    const [low, high] = wilsonCi95(passed, slice.length);
    return {
      domain,
      passed,
      total: slice.length,
      accuracyPct: slice.length ? Number(((passed / slice.length) * 100).toFixed(1)) : 0,
      ci95LowPct: low,
      ci95HighPct: high,
    };
  });

  const pctFor = (d: BenchmarkDomain) => domains.find((x) => x.domain === d)?.accuracyPct ?? 0;

  return {
    benchmarkName: 'UAE-MedSafe-100',
    version: '1.0.0',
    generatedAtISO: new Date().toISOString(),
    totalCases,
    totalPassed,
    overallAccuracyPct: Number(((totalPassed / totalCases) * 100).toFixed(1)),
    overallCi95LowPct,
    overallCi95HighPct,
    medianLatencyMs,
    p95LatencyMs,
    clinicalHighlights: {
      panicLabSensitivityPct: pctFor('panic_labs'),
      specimenSpecificityPct: pctFor('specimen_specificity'),
      adversarialFactCheckAccuracyPct: pctFor('adversarial_fact_check'),
      pdplPiiBarcodeAccuracyPct: pctFor('pdpl_pii_barcode'),
    },
    domains,
    results,
  };
}
