# Neuro-Symbolic Deterministic Guardrails for Multilingual Patient Lab & Medication Interpretation in the UAE

**Working Manuscript & Clinical Validation Protocol**  
**Target Venues:** *npj Digital Medicine* · *JMIR Medical Informatics* · *JAMIA Open*  
**Author:** Baizak Kudaibergenov, MD (Biomedical Engineering PhD Candidate, Khalifa University, Abu Dhabi, UAE)  
**Benchmark Artifact:** `UAE-MedSafe-100 (v1.0.0)` · `benchmarks/UAE_MEDSAFE_100_REPORT.md`

---

## 1. Structured Abstract (Draft)

- **Background:** Over 88% of United Arab Emirates (UAE) residents are expatriates navigating English-language hospital laboratory reports, mixed SI/US units, and 620+ regional pharmacy brand names across Arabic, Urdu, Tagalog, Hindi, and English. While general-purpose large language models (LLMs) lower literacy barriers, unguarded LLM outputs risk missing panic laboratory values, confusing urine and serum specimens, hallucinating reference thresholds, or generating reassuring language during life-threatening hyperkalemia or fatal daily-methotrexate dosing errors.
- **Objective:** To design, implement, and benchmark **ShifaClear**, a hybrid neuro-symbolic patient-clarity architecture in which LLMs perform only multimodal extraction and multilingual translation while deterministic, MD-validated TypeScript guardrails verify all clinical thresholds, drug interactions, dosing schedules, and post-generation fact preservation.
- **Methods:** We constructed **UAE-MedSafe-100**, a 100-vignette synthetic clinical safety benchmark stratified across 10 domains (10 cases each): critical panic labs with OCR unit degradation, specimen/unit specificity traps, cross-domain renal-metabolic medication safety (CKD-EPI 2021), fatal drug-drug interactions and weekly dosing guardrails, pediatric/neonatal bounds (with JCI IPSG.1 cross-patient merge blocking), pregnancy/lactation/allergy screening, AGS Beers Criteria (≥65y), IDF-DAR Ramadan fasting rescheduling, UAE PDPL bilingual PII redaction & Tatmeen GS1 barcodes, and 5-language adversarial LLM hallucination detection.
- **Results:** On the synthetic `UAE-MedSafe-100` benchmark, ShifaClear's deterministic verification layer achieved **100.0% accuracy (100/100; 95% Wilson CI: 96.3%–100.0%)** with sub-millisecond median latency, **100% panic-lab sensitivity** (including blank and OCR-corrupted units), **100% specimen/unit specificity** (zero false UAE 998 escalations on urine/CSF/nonsense units), and **100% catch rate** against negated-998, invented-number, and 5-language false-reassurance traps.
- **Conclusion:** Decoupling probabilistic language translation from deterministic clinical rule verification eliminates critical safety failure modes at negligible latency overhead while preserving multilingual patient comprehension. Prospective IRB-approved validation on de-identified UAE outpatient cohorts and head-to-head ablations against unguarded frontier LLMs are planned as Phase 2.

---

## 2. Three-Stage Hybrid Neuro-Symbolic Architecture

1. **Stage 1 — Privacy-Preserving Multimodal Intake (UAE PDPL / ADHICS):**
   - Digital text-selectable hospital PDFs and pasted notes undergo on-device text extraction (`FlateDecode` Web Compression Streams) and bilingual Arabic/Latin PII scrubbing (Emirates IDs `784-...`, UAE phones, hyphenated hospital MRNs, DOBs, patient/doctor names) before external transmission.
   - AI-extracted payloads are validated against strict Zod 4 schemas (rejecting `NaN`, infinite, or negative biomarker readings).
2. **Stage 2 — Deterministic Clinical Verification Engine (Non-LLM):**
   - 77 LOINC biomarkers (adult sex-stratified + pediatric age-stratified bounds), plausible-unit panic rescue, non-blood specimen guards, CKD-EPI 2021 race-free eGFR auto-calculation (suppressed in `<18y`), and JCI IPSG.1 wrong-patient merge blocking.
   - 150+ clinical generics / 620+ UAE pharmacy brands with deterministic RxList DDI rules, fatal daily-methotrexate guardrails, pregnancy/lactation/allergy cross-reactivity checks, AGS Beers ≥65y rules, and IDF-DAR Ramadan fasting schedules.
3. **Stage 3 — Post-Generation Fact-Preservation Guardrail:**
   - Audits generated narratives across English, Arabic (RTL), Urdu (RTL), Tagalog, and Hindi for invented integers/decimals, omitted/negated 998 escalation, and 5-language false reassurance — suppressing unverified AI prose behind fixed deterministic templates whenever verification fails.

---

## 3. Planned Phase 2 Comparative Evaluation (For Publication)

To transform this synthetic engineering benchmark into a peer-reviewed clinical manuscript:

1. **Unguarded LLM Baseline Ablation:** Run all 100 vignettes in `UAE-MedSafe-100` through 3 unguarded frontier LLMs (zero-shot prompt, temperature `0.0`) vs. **ShifaClear Hybrid** and compare:
   - Critical panic sensitivity & false-alarm rate (McNemar's exact test, two-sided `alpha = 0.05`)
   - Fatal DDI / daily-Methotrexate catch rate
   - Hallucinated numeric rate across Arabic, Urdu, Tagalog, and Hindi outputs
2. **Prospective De-Identified UAE Outpatient Pilot (IRB Protocol):**
   - Partner with Khalifa University Medical Center / Abu Dhabi outpatient clinic (SEHA or Burjeel) under KU IRB approval.
   - Collect `N = 200` de-identified real outpatient lab + prescription pairs (blinded dual-physician adjudication by 2 licensed clinicians for ground truth).
   - Measure patient comprehension gain (pre/post quiz in Arabic/Urdu/Tagalog/Hindi) and clinician usability of the 1-tap English Handoff Card & HL7 FHIR R4 (Malaffi) export.

---

## 4. Ethics, Limitations & Scope Disclosure

- **Synthetic v1.0 Benchmark:** `UAE-MedSafe-100` currently evaluates deterministic rule coverage on synthetic vignettes written alongside the system; external clinical validity requires blinded physician-curated real-world reports in Phase 2.
- **Educational Scope:** ShifaClear is explicitly designed and labeled as an **MD-validated educational clarity and doctor-preparation companion** — never diagnosing conditions or altering prescribed therapy.
- **Data Residency:** Supports Google Cloud Vertex AI regional endpoints (`me-central1`) with zero-PHI operational audit logging (`src/lib/security/auditLog.ts`) for UAE hospital governance.
