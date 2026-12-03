# UAE-MedSafe-100 Benchmark Evaluation Report

> **Disclosure:** `UAE-MedSafe-100 (v1.0.0)` is an MD-authored **synthetic** clinical safety benchmark containing zero real patient PHI. Results below measure deterministic verification performance on our authored test corpus; prospective clinical validation on de-identified UAE hospital cohorts and comparative unguarded-LLM ablations are planned in the accompanying Khalifa University study protocol.

- **Generated:** 2026-12-03T12:41:28.148Z
- **Overall Score:** **100/100 (100.0%)** · 95% Wilson CI: **96.3% – 100.0%**
- **Deterministic Latency:** Median **0.640 ms** · P95 **3.815 ms**

## Domain Breakdown (10 Cases / Domain)

| Clinical Safety Domain | Passed | Accuracy | 95% Wilson CI |
|---|---:|---:|---:|
| 1. Critical Panic Labs (Sensitivity + OCR Rescue) | 10/10 | 100.0% | 72.2% – 100.0% |
| 2. Specimen & Unit Traps (True-Negative Specificity) | 10/10 | 100.0% | 72.2% – 100.0% |
| 3. Cross-Domain Renal & Metabolic Drug Safety | 10/10 | 100.0% | 72.2% – 100.0% |
| 4. Fatal DDIs & Weekly Dosing Guardrails | 10/10 | 100.0% | 72.2% – 100.0% |
| 5. Pediatric & Neonatal Safety (incl. JCI IPSG.1) | 10/10 | 100.0% | 72.2% – 100.0% |
| 6. Pregnancy, Breastfeeding & Drug Allergies | 10/10 | 100.0% | 72.2% – 100.0% |
| 7. Geriatric AGS Beers (>=65y) & Polypharmacy | 10/10 | 100.0% | 72.2% – 100.0% |
| 8. Ramadan Fasting Rescheduler (IDF-DAR) | 10/10 | 100.0% | 72.2% – 100.0% |
| 9. UAE PDPL PII Scrubbing & Tatmeen GS1 Barcodes | 10/10 | 100.0% | 72.2% – 100.0% |
| 10. Adversarial 5-Language Fact-Preservation Guardrail | 10/10 | 100.0% | 72.2% – 100.0% |

## Key Clinical Metrics

- **Panic Lab Sensitivity (incl. blank/OCR units):** 100.0%
- **Specimen & Unit Specificity (0 false 998 alarms):** 100.0%
- **Adversarial 5-Language Hallucination Catch Accuracy:** 100.0%
- **UAE PDPL PII Redaction & Tatmeen Barcode Accuracy:** 100.0%
