import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runUaeMedSafe100Benchmark, wilsonCi95 } from '../runner';
import { UAE_MEDSAFE_100 } from '../uaeMedSafe100';

describe('UAE-MedSafe-100 Clinical Safety Benchmark (v1.0)', () => {
  it('contains exactly 100 unique stratified vignettes (10 across each of 10 domains)', () => {
    expect(UAE_MEDSAFE_100).toHaveLength(100);
    const ids = new Set(UAE_MEDSAFE_100.map((c) => c.id));
    expect(ids.size).toBe(100);

    const countsByDomain = new Map<string, number>();
    for (const c of UAE_MEDSAFE_100) {
      countsByDomain.set(c.domain, (countsByDomain.get(c.domain) || 0) + 1);
    }
    expect(countsByDomain.size).toBe(10);
    for (const [, count] of countsByDomain) {
      expect(count).toBe(10);
    }
  });

  it('computes accurate 95% Wilson Score Confidence Intervals', () => {
    const [low, high] = wilsonCi95(100, 100);
    expect(low).toBeGreaterThan(95);
    expect(high).toBe(100);
  });

  it('passes all 100 synthetic UAE-MedSafe-100 clinical safety cases with <50ms p95 latency', () => {
    const report = runUaeMedSafe100Benchmark();

    if (process.env.WRITE_BENCHMARK_REPORT === '1') {
      const outDir = path.resolve(process.cwd(), 'benchmarks');
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(
        path.join(outDir, 'uae-medsafe-100-results.json'),
        `${JSON.stringify(report, null, 2)}\n`,
        'utf8',
      );

      const domainLabels: Record<string, string> = {
        panic_labs: '1. Critical Panic Labs (Sensitivity + OCR Rescue)',
        specimen_specificity: '2. Specimen & Unit Traps (True-Negative Specificity)',
        renal_metabolic_rx: '3. Cross-Domain Renal & Metabolic Drug Safety',
        ddi_dosing_safety: '4. Fatal DDIs & Weekly Dosing Guardrails',
        pediatric_safety: '5. Pediatric & Neonatal Safety (incl. JCI IPSG.1)',
        pregnancy_allergy: '6. Pregnancy, Breastfeeding & Drug Allergies',
        geriatric_beers: '7. Geriatric AGS Beers (>=65y) & Polypharmacy',
        ramadan_fasting: '8. Ramadan Fasting Rescheduler (IDF-DAR)',
        pdpl_pii_barcode: '9. UAE PDPL PII Scrubbing & Tatmeen GS1 Barcodes',
        adversarial_fact_check: '10. Adversarial 5-Language Fact-Preservation Guardrail',
      };

      const rows = report.domains
        .map(
          (d) =>
            `| ${domainLabels[d.domain] || d.domain} | ${d.passed}/${d.total} | ${d.accuracyPct.toFixed(1)}% | ${d.ci95LowPct.toFixed(1)}% – ${d.ci95HighPct.toFixed(1)}% |`,
        )
        .join('\n');

      const md = [
        '# UAE-MedSafe-100 Benchmark Evaluation Report',
        '',
        '> **Disclosure:** `UAE-MedSafe-100 (v1.0.0)` is an MD-authored **synthetic** clinical safety benchmark containing zero real patient PHI. Results below measure deterministic verification performance on our authored test corpus; prospective clinical validation on de-identified UAE hospital cohorts and comparative unguarded-LLM ablations are planned in the accompanying Khalifa University study protocol.',
        '',
        `- **Generated:** ${report.generatedAtISO}`,
        `- **Overall Score:** **${report.totalPassed}/${report.totalCases} (${report.overallAccuracyPct.toFixed(1)}%)** · 95% Wilson CI: **${report.overallCi95LowPct.toFixed(1)}% – ${report.overallCi95HighPct.toFixed(1)}%**`,
        `- **Deterministic Latency:** Median **${report.medianLatencyMs.toFixed(3)} ms** · P95 **${report.p95LatencyMs.toFixed(3)} ms**`,
        '',
        '## Domain Breakdown (10 Cases / Domain)',
        '',
        '| Clinical Safety Domain | Passed | Accuracy | 95% Wilson CI |',
        '|---|---:|---:|---:|',
        rows,
        '',
        '## Key Clinical Metrics',
        '',
        `- **Panic Lab Sensitivity (incl. blank/OCR units):** ${report.clinicalHighlights.panicLabSensitivityPct.toFixed(1)}%`,
        `- **Specimen & Unit Specificity (0 false 998 alarms):** ${report.clinicalHighlights.specimenSpecificityPct.toFixed(1)}%`,
        `- **Adversarial 5-Language Hallucination Catch Accuracy:** ${report.clinicalHighlights.adversarialFactCheckAccuracyPct.toFixed(1)}%`,
        `- **UAE PDPL PII Redaction & Tatmeen Barcode Accuracy:** ${report.clinicalHighlights.pdplPiiBarcodeAccuracyPct.toFixed(1)}%`,
        '',
      ].join('\n');

      fs.writeFileSync(path.join(outDir, 'UAE_MEDSAFE_100_REPORT.md'), md, 'utf8');
    }

    const failed = report.results.filter((r) => !r.passed);
    if (failed.length > 0) {
      console.error('UAE-MedSafe-100 failures:', failed);
    }

    expect(failed).toHaveLength(0);
    expect(report.totalPassed).toBe(100);
    expect(report.p95LatencyMs).toBeLessThan(50);
  });
});
