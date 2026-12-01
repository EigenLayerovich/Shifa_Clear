import { UAE_DRUG_REGISTRY, type DrugProfile } from './drugRegistry';
import type {
  ClinicalAlert,
  DrugAllergyClass,
  EvaluatedBiomarker,
  EvaluatedMedication,
  FoodRule,
  PatientContext,
  RawMedication,
  TimeSlot,
} from './types';

export { UAE_DRUG_REGISTRY };

interface ResolvedMedEntry {
  evaluated: EvaluatedMedication;
  profile?: DrugProfile;
}

function resolveDrugProfile(brandName: string, genericHint?: string): DrugProfile | undefined {
  // 1. Exact genericName match takes top priority (prevents "Calcium + Vitamin D3" matching "Vitamin D3")
  if (genericHint) {
    const cleanGeneric = genericHint.trim().toLowerCase();
    const exactGeneric = UAE_DRUG_REGISTRY.find(
      (entry) => entry.genericName.toLowerCase() === cleanGeneric,
    );
    if (exactGeneric) return exactGeneric;
  }

  const haystack = `${brandName} ${genericHint || ''}`.toLowerCase();
  // 2. Match longest alias first so "panadol cold" or "janumet" matches specifically before shorter tokens
  let bestMatch: { profile: DrugProfile; aliasLen: number } | undefined;

  for (const entry of UAE_DRUG_REGISTRY) {
    for (const alias of entry.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const boundaryRegex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
      // Strict word-boundary match ONLY (prevents unknown "Proxenol" matching "proxen" / Naproxen)
      if (boundaryRegex.test(haystack)) {
        if (!bestMatch || alias.length > bestMatch.aliasLen) {
          bestMatch = { profile: entry, aliasLen: alias.length };
        }
      }
    }
  }
  return bestMatch?.profile;
}

export function parseScheduleSlots(frequency: string, timingNotes = '', drugClass = ''): TimeSlot[] {
  // Normalize dotted Latin dosing abbreviations ("b.i.d." -> "bid", "t.i.d." -> "tid", "q.i.d." -> "qid", "o.d." -> "od", "p.r.n." -> "prn")
  const rawCombined = `${frequency} ${timingNotes}`.toLowerCase();
  const text = rawCombined.replace(/\b([a-z])\.([a-z])\.([a-z])\.([a-z])\.?/g, '$1$2$3$4')
    .replace(/\b([a-z])\.([a-z])\.([a-z])\.?/g, '$1$2$3')
    .replace(/\b([a-z])\.([a-z])\.?/g, '$1$2');

  // Weekly / non-daily schedules MUST NOT be placed in the daily morning timetable!
  if (/\b(weekly|once\s*(?:a\s*)?week|every\s*week|q7d|q1w|qw|ow|every\s*(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/.test(text)) {
    return ['weekly'];
  }

  // PRN / As-Needed / STAT single-dose medications
  if (/\b(prn|as\s*needed|when\s*needed|when\s*required|if\s*needed|sos|stat|single\s*dose|once\s*only)\b/.test(text)) {
    return ['as_needed'];
  }

  // Support standard Gulf / South Asian / European numeric dosing notation (e.g. "1-0-1", "1+0+1", "1/0/1", "1-1-1-1")
  const numeric4 = text.match(/(?:^|[^\d])([0-9])\s*[-/+]\s*([0-9])\s*[-/+]\s*([0-9])\s*[-/+]\s*([0-9])(?:$|[^\d])/);
  if (numeric4) {
    const slots: TimeSlot[] = [];
    if (Number(numeric4[1]) > 0) slots.push('morning');
    if (Number(numeric4[2]) > 0) slots.push('afternoon');
    if (Number(numeric4[3]) > 0) slots.push('evening');
    if (Number(numeric4[4]) > 0) slots.push('bedtime');
    if (slots.length > 0) return slots;
  }
  const numeric3 = text.match(/(?:^|[^\d])([0-9])\s*[-/+]\s*([0-9])\s*[-/+]\s*([0-9])(?:$|[^\d])/);
  if (numeric3) {
    const slots: TimeSlot[] = [];
    if (Number(numeric3[1]) > 0) slots.push('morning');
    if (Number(numeric3[2]) > 0) slots.push('afternoon');
    if (Number(numeric3[3]) > 0) slots.push('evening');
    if (slots.length > 0) return slots;
  }

  if (/\b(qid|q4h|q6h|every\s*[46]\s*(?:h|hr|hrs|hours?)|[46]\s*times|four\s*times)\b/.test(text)) {
    return ['morning', 'afternoon', 'evening', 'bedtime'];
  }
  if (/\b(tds|tid|q8h|every\s*8\s*(?:h|hr|hrs|hours?)|thrice(?:\s*daily)?|3\s*times|three\s*times)\b/.test(text)) {
    return ['morning', 'afternoon', 'evening'];
  }
  if (/\b(bd|bid|q12h|every\s*12\s*(?:h|hr|hrs|hours?)|twice(?:\s*daily)?|2\s*times|two\s*times)\b/.test(text)) {
    return ['morning', 'evening'];
  }
  if (/\b(bedtime|hs|qhs|at night|before sleep|night)\b/.test(text)) {
    return ['bedtime'];
  }
  if (/\b(evening|dinner|pm)\b/.test(text)) {
    return ['evening'];
  }
  if (/\b(lunch|noon|midday|afternoon)\b/.test(text)) {
    return ['afternoon'];
  }
  if (/\b(morning|breakfast|am|od|qd|once daily|daily|every morning)\b/.test(text)) {
    if (drugClass === 'statin_cyp3a4' && text.includes('simvastatin')) return ['bedtime'];
    if (drugClass === 'anticoagulant_vka' || drugClass === 'leukotriene_antagonist') return ['evening'];
    if (drugClass === 'sedative_z_drug') return ['bedtime'];
    if (drugClass === 'calcium_supplement') return ['afternoon'];
    return ['morning'];
  }
  // Inherently once-weekly drugs (Methotrexate, Alendronate/Fosamax) default to 'weekly', NEVER daily morning!
  if (drugClass === 'dmard_mtx' || drugClass === 'bisphosphonate') return ['weekly'];
  if (drugClass === 'calcium_supplement') return ['afternoon'];
  if (drugClass === 'sedative_z_drug') return ['bedtime'];
  return ['morning'];
}

function inferFoodRule(timingNotes = '', defaultRule: FoodRule = 'any'): FoodRule {
  const lower = timingNotes.toLowerCase();
  if (lower.includes('empty stomach') || lower.includes('4 hour') || lower.includes('separate')) {
    return 'empty_stomach_separate';
  }
  if (lower.includes('before food') || lower.includes('before meal') || lower.includes('before breakfast') || /\bac\b/.test(lower)) {
    return 'before_food';
  }
  if (lower.includes('after food') || lower.includes('after meal') || /\bpc\b/.test(lower)) {
    return 'after_food';
  }
  if (lower.includes('with food') || lower.includes('with meal') || lower.includes('with lunch') || lower.includes('with dinner')) {
    return 'with_food';
  }
  return defaultRule;
}

export interface MedicationSafetyContext {
  age: number;
  sex?: PatientContext['sex'];
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  allergies?: DrugAllergyClass[];
}

export function evaluateMedications(
  rawMeds: RawMedication[],
  evaluatedBiomarkers: EvaluatedBiomarker[] = [],
  patientAgeOrContext: number | MedicationSafetyContext = 45,
): { medications: EvaluatedMedication[]; alerts: ClinicalAlert[] } {
  const safetyCtx: MedicationSafetyContext =
    typeof patientAgeOrContext === 'number'
      ? { age: patientAgeOrContext }
      : patientAgeOrContext;
  const patientAge = safetyCtx.age;
  const entries: ResolvedMedEntry[] = rawMeds.map((med, idx) => {
    const profile = resolveDrugProfile(med.brandName, med.genericName);
    const drugClass = profile?.drugClass || 'other';
    const slots = parseScheduleSlots(med.frequency, med.timingNotes, drugClass);
    const foodRule = inferFoodRule(med.timingNotes, profile?.defaultFoodRule || 'any');

    // Always preserve high-alert registry safety notes (e.g., Methotrexate "ONCE WEEKLY ONLY")
    // even when custom prescription timingNotes are provided!
    const defaultNote = profile?.defaultTimingNote || '';
    const isHighAlertDefault = /CRITICAL|ONCE WEEKLY|NEVER DAILY/i.test(defaultNote);
    const timingInstruction =
      med.timingNotes && isHighAlertDefault && !med.timingNotes.toLowerCase().includes('weekly')
        ? `${defaultNote} (${med.timingNotes})`
        : med.timingNotes || defaultNote || 'Take as prescribed by your doctor.';

    return {
      profile,
      evaluated: {
        id: `med-${idx + 1}-${(profile?.genericName || med.brandName).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        brandName: med.brandName,
        genericName: profile?.genericName || med.genericName || med.brandName,
        drugClass,
        dose: med.dose,
        frequencyRaw: med.frequency,
        slots,
        foodRule,
        timingInstruction,
        duration: med.duration,
        hasSafetyFlag: false,
      },
    };
  });

  const alerts: ClinicalAlert[] = [];
  const byClass = (...classes: string[]) =>
    entries.filter((e) => classes.includes(e.evaluated.drugClass));
  const byTag = (tag: string) =>
    entries.filter((e) => e.profile?.tags?.includes(tag));

  const dedupe = (list: ResolvedMedEntry[]) => {
    const seen = new Set<string>();
    return list.filter((e) => {
      if (seen.has(e.evaluated.id)) return false;
      seen.add(e.evaluated.id);
      return true;
    });
  };
  const names = (list: ResolvedMedEntry[]) =>
    dedupe(list)
      .map((e) => e.evaluated.brandName)
      .join('/');
  const involvedLabels = (list: ResolvedMedEntry[]) =>
    dedupe(list).map((e) => `${e.evaluated.brandName} (${e.evaluated.genericName})`);

  const markFlag = (list: ResolvedMedEntry[], summary: string) => {
    for (const item of dedupe(list)) {
      item.evaluated.hasSafetyFlag = true;
      item.evaluated.safetyFlagSummary = item.evaluated.safetyFlagSummary
        ? `${item.evaluated.safetyFlagSummary} • ${summary}`
        : summary;
    }
  };

  // =========================================================================
  // 1. CRITICAL CONTRAINDICATIONS (RxList High-Alert Life-Threatening Rules)
  // =========================================================================

  // 1A: Nitrates + PDE5 Inhibitors (Catastrophic Hypotension — Absolute Contraindication)
  const nitrates = byClass('nitrate');
  const pde5 = byClass('pde5_inhibitor');
  if (nitrates.length > 0 && pde5.length > 0) {
    const group = [...nitrates, ...pde5];
    markFlag(group, 'CONTRAINDICATED: Severe BP drop');
    alerts.push({
      id: 'alert-nitrate-pde5',
      severity: 'critical',
      category: 'drug_interaction',
      title: 'CONTRAINDICATED: Fatal Blood Pressure Drop Risk (Nitrate + PDE5 Inhibitor)',
      clinicalRationale: `Combining ${names(nitrates)} with ${names(pde5)} causes synergistic vasodilation that can trigger catastrophic, life-threatening hypotension, fainting, heart attack, or stroke.`,
      recommendedAction:
        'NEVER take these medications together (keep at least 24h after Sildenafil / 48h after Tadalafil before any nitrate). If already taken together with dizziness or chest pain, call 998 immediately.',
      involvedItems: involvedLabels(group),
      emergencyNumber: '998',
      ruleId: 'RX_NITRATE_PDE5_CONTRAINDICATED',
    });
  }

  // 1B: Clarithromycin / Strong CYP3A4+P-gp Inhibitors + Colchicine (Fatal Toxicity)
  const strongCypPgp = entries.filter(
    (e) => e.profile?.tags?.includes('cyp3a4_inhibitor') && e.profile?.tags?.includes('pgp_inhibitor'),
  );
  const colchicine = byClass('colchicine');
  if (strongCypPgp.length > 0 && colchicine.length > 0) {
    const group = [...strongCypPgp, ...colchicine];
    markFlag(group, 'CRITICAL: Colchicine toxicity');
    alerts.push({
      id: 'alert-cyp-colchicine',
      severity: 'critical',
      category: 'drug_interaction',
      title: 'CRITICAL: Potentially Fatal Colchicine Toxicity Interaction',
      clinicalRationale: `${names(strongCypPgp)} strongly blocks CYP3A4 and P-gp clearance of ${names(colchicine)}, causing rapid toxic accumulation (bone marrow failure, muscle breakdown, organ toxicity).`,
      recommendedAction:
        'Do NOT combine these medicines. Contact your prescribing doctor or pharmacist immediately for an alternative antibiotic or gout therapy.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_CYP3A4_COLCHICINE_TOXICITY',
    });
  }

  // 1C: Allopurinol / Febuxostat + Azathioprine (Severe Myelosuppression)
  const xoInhibitors = byClass('xanthine_oxidase_inhibitor');
  const thiopurines = byClass('thiopurine');
  if (xoInhibitors.length > 0 && thiopurines.length > 0) {
    const group = [...xoInhibitors, ...thiopurines];
    markFlag(group, 'CRITICAL: Bone marrow toxicity');
    alerts.push({
      id: 'alert-xo-thiopurine',
      severity: 'critical',
      category: 'drug_interaction',
      title: 'CRITICAL: Severe Bone Marrow Toxicity Risk (Allopurinol/Febuxostat + Azathioprine)',
      clinicalRationale: `${names(xoInhibitors)} blocks xanthine oxidase breakdown of ${names(thiopurines)}, multiplying toxic blood levels and risking life-threatening pancytopenia/infection.`,
      recommendedAction:
        'Contact your rheumatologist/specialist urgently before taking these together; febuxostat + azathioprine is strictly contraindicated.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_XO_THIOPURINE_MYELOTOX',
    });
  }

  // 1D: Dual Systemic Anticoagulants (Warfarin + DOAC or two DOACs)
  const anticoagulants = byTag('anticoagulant');
  if (anticoagulants.length >= 2) {
    markFlag(anticoagulants, 'CRITICAL: Dual anticoagulation');
    alerts.push({
      id: 'alert-dual-anticoag',
      severity: 'critical',
      category: 'duplicate_therapy',
      title: 'CRITICAL: Two Systemic Blood Thinners Listed Together',
      clinicalRationale: `${names(anticoagulants)} are both full-strength anticoagulants; taking them simultaneously dramatically escalates major internal bleeding risk.`,
      recommendedAction:
        'Verify immediately with your cardiologist or pharmacist before taking both — one may have been meant to replace the other.',
      involvedItems: involvedLabels(anticoagulants),
      ruleId: 'RX_DUAL_ANTICOAGULANT',
    });
  }

  // 1E: ISMP High-Alert Fatal Error — Daily Methotrexate (MUST Be Once Weekly for Non-Oncologic Use!)
  const methotrexateEntries = byClass('dmard_mtx');
  const dailyMethotrexate = methotrexateEntries.filter((e) => {
    const freqText = `${e.evaluated.frequencyRaw} ${e.evaluated.timingInstruction}`.toLowerCase();
    const explicitlyWeekly = /\b(weekly|once\s*(?:a\s*)?week|every\s*week|q7d|q1w|qw)\b/.test(
      e.evaluated.frequencyRaw.toLowerCase(),
    );
    const hasDailySlot = e.evaluated.slots.some((s) =>
      ['morning', 'afternoon', 'evening', 'bedtime'].includes(s),
    );
    return !explicitlyWeekly && (hasDailySlot || /\b(od|qd|daily|bd|bid|tds|tid|qid|1[-/+]0[-/+]1)\b/.test(freqText));
  });
  if (dailyMethotrexate.length > 0) {
    markFlag(dailyMethotrexate, 'CRITICAL: Daily Methotrexate Fatal Error');
    // Remove daily Methotrexate from routine daily slots so the UI never tells a patient to take it daily!
    for (const mtx of dailyMethotrexate) {
      mtx.evaluated.slots = ['weekly'];
    }
    alerts.push({
      id: 'alert-methotrexate-daily-fatal',
      severity: 'critical',
      category: 'drug_interaction',
      title: 'CRITICAL FATAL DOSING ERROR: Daily Methotrexate Detected (Must Be ONCE WEEKLY)',
      clinicalRationale: `${names(dailyMethotrexate)} appears scheduled daily ("${dailyMethotrexate[0].evaluated.frequencyRaw}"). For autoimmune conditions (rheumatoid arthritis, psoriasis), taking Methotrexate daily instead of ONCE WEEKLY is a well-documented cause of fatal bone marrow suppression, severe infection, and organ toxicity.`,
      recommendedAction:
        'HOLD and verify immediately with your prescribing doctor or pharmacist BEFORE taking another dose. If you have already taken Methotrexate on consecutive days, seek urgent Emergency Department evaluation or call 998 immediately.',
      involvedItems: involvedLabels(dailyMethotrexate),
      emergencyNumber: '998',
      ruleId: 'RX_METHOTREXATE_DAILY_FATAL',
    });
  }

  // =========================================================================
  // 2. MAJOR DRUG-DRUG INTERACTIONS (RxList Clinical Monographs)
  // =========================================================================

  // 2A: "Triple Whammy" AKI Risk (ACEi/ARB/ARNI + Diuretic + NSAID)
  const raas = byTag('raas');
  const diuretics = byTag('diuretic');
  const nsaids = byClass('nsaid');
  if (raas.length > 0 && diuretics.length > 0 && nsaids.length > 0) {
    const group = [...raas, ...diuretics, ...nsaids];
    markFlag(group, 'Triple Whammy kidney risk');
    alerts.push({
      id: 'alert-triple-whammy',
      severity: 'major',
      category: 'drug_interaction',
      title: 'High Kidney Risk Combination ("Triple Whammy")',
      clinicalRationale: `Combining ${names(raas)} (blood pressure blocker), ${names(diuretics)} (water pill), and ${names(nsaids)} (NSAID painkiller) significantly increases risk of Acute Kidney Injury (AKI), especially in UAE heat or dehydration.`,
      recommendedAction:
        'Contact your prescribing physician or pharmacist promptly to review safer pain-relief alternatives before continuing the NSAID. Do NOT stop blood pressure or heart medicines without medical guidance.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_TRIPLE_WHAMMY_AKI',
    });
  }

  // 2B: Dual RAAS Blockade (ACEi + ARB or ACEi + Entresto ARNI)
  const acei = byClass('ace_inhibitor');
  const arbsAndArni = byClass('arb', 'arni');
  if (acei.length > 0 && arbsAndArni.length > 0) {
    const group = [...acei, ...arbsAndArni];
    const hasArni = byClass('arni').length > 0;
    markFlag(group, hasArni ? 'CONTRAINDICATED: Angioedema' : 'Dual RAAS blockade');
    alerts.push({
      id: 'alert-dual-raas',
      severity: hasArni ? 'critical' : 'major',
      category: 'drug_interaction',
      title: hasArni
        ? 'CONTRAINDICATED: ACE Inhibitor + Entresto (Severe Angioedema Risk)'
        : 'Dual RAAS Blockade (ACE Inhibitor + ARB Together)',
      clinicalRationale: hasArni
        ? `Combining ${names(acei)} with ${names(arbsAndArni)} carries a severe risk of life-threatening airway swelling (angioedema); a 36-hour washout is mandatory.`
        : `Taking ${names(acei)} and ${names(arbsAndArni)} together increases risk of low blood pressure, high potassium, and kidney decline without added clinical benefit.`,
      recommendedAction:
        'Confirm immediately with your prescribing doctor or pharmacist before taking both blood pressure medicines.',
      involvedItems: involvedLabels(group),
      ruleId: hasArni ? 'RX_ACEI_ARNI_ANGIOEDEMA' : 'RX_DUAL_RAAS_BLOCKADE',
    });
  }

  // 2C: Hyperkalemia Stack (RAAS blocker + K-sparing diuretic / K+ supplement / Bactrim)
  const kSparingOrSupp = byClass('k_sparing_diuretic', 'potassium_supplement', 'sulfonamide_antibiotic');
  if (raas.length > 0 && kSparingOrSupp.length > 0) {
    const group = [...raas, ...kSparingOrSupp];
    markFlag(group, 'Hyperkalemia monitoring');
    alerts.push({
      id: 'alert-raas-hyperkalemia',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Elevated Blood Potassium (Hyperkalemia) Interaction Risk',
      clinicalRationale: `Combining ${names(raas)} with ${names(kSparingOrSupp)} reduces potassium excretion by the kidneys, raising the risk of dangerous hyperkalemia and heart rhythm disturbances.`,
      recommendedAction:
        'Ask your physician when to check blood potassium (K+) and creatinine—especially within 1–2 weeks of starting or changing doses. Avoid potassium salt substitutes.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_RAAS_HYPERKALEMIA_STACK',
    });
  }

  // 2D: Clopidogrel (Plavix) + Omeprazole/Esomeprazole (CYP2C19 Inhibition)
  const clopidogrel = byClass('antiplatelet_clopidogrel');
  const cyp2c19Ppi = byClass('ppi_cyp2c19');
  if (clopidogrel.length > 0 && cyp2c19Ppi.length > 0) {
    const group = [...clopidogrel, ...cyp2c19Ppi];
    markFlag(group, 'CYP2C19 reduces Plavix effect');
    alerts.push({
      id: 'alert-clopidogrel-ppi',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Reduced Heart/Stent Protection: Clopidogrel + Omeprazole/Esomeprazole',
      clinicalRationale: `${names(cyp2c19Ppi)} strongly inhibits the CYP2C19 liver enzyme needed to activate ${names(clopidogrel)}, weakening antiplatelet protection against blood clots.`,
      recommendedAction:
        'Ask your doctor or pharmacist about switching the stomach acid medicine to Pantoprazole (Controloc) or Famotidine, which do not block Clopidogrel activation.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_CLOPIDOGREL_CYP2C19_PPI',
    });
  }

  // 2E: Warfarin + Strong CYP2C9 Inhibitors (Metronidazole, Fluconazole, Bactrim, Amiodarone)
  const warfarin = byClass('anticoagulant_vka');
  const cyp2c9Inhib = byTag('cyp2c9_inhibitor');
  if (warfarin.length > 0 && cyp2c9Inhib.length > 0) {
    const group = [...warfarin, ...cyp2c9Inhib];
    markFlag(group, 'Major INR / bleeding spike');
    alerts.push({
      id: 'alert-warfarin-cyp2c9',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Major Bleeding & INR Spike Risk (Warfarin Interaction)',
      clinicalRationale: `${names(cyp2c9Inhib)} strongly inhibits liver breakdown of ${names(warfarin)}, causing INR to climb rapidly and raising major bleeding risk.`,
      recommendedAction:
        'Notify your anticoagulation clinic or doctor immediately — an early INR check and temporary warfarin dose adjustment are typically required.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_WARFARIN_CYP2C9_BLEED',
    });
  }

  // 2F: Antithrombotic (Anticoagulant or Antiplatelet) + NSAID or Systemic Steroid
  const bloodThinners = [...byTag('anticoagulant'), ...byTag('antiplatelet')];
  const giOffenders = [...nsaids, ...byClass('systemic_steroid')];
  if (bloodThinners.length > 0 && giOffenders.length > 0) {
    const group = [...bloodThinners, ...giOffenders];
    markFlag(group, 'Elevated GI bleeding risk');
    alerts.push({
      id: 'alert-bleeding-nsaid',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Increased Gastrointestinal Bleeding Risk',
      clinicalRationale: `Combining ${names(bloodThinners)} with ${names(giOffenders)} markedly raises the risk of stomach ulcers and gastrointestinal bleeding.`,
      recommendedAction:
        'Discuss safer pain alternatives or stomach-protective therapy (PPI) with your physician before taking these together; seek urgent care for black stools or vomiting blood.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_ANTITHROMBOTIC_NSAID',
    });
  }

  // 2G: CYP3A4 Statin (Simvastatin / Atorvastatin) + Strong CYP3A4 Inhibitors
  const cypStatins = byClass('statin_cyp3a4');
  const cyp3a4Inhibitors = byTag('cyp3a4_inhibitor');
  if (cypStatins.length > 0 && cyp3a4Inhibitors.length > 0) {
    const group = [...cypStatins, ...cyp3a4Inhibitors];
    markFlag(group, 'Muscle injury interaction');
    alerts.push({
      id: 'alert-statin-cyp3a4',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Statin + CYP3A4 Inhibitor Interaction (Muscle Toxicity Risk)',
      clinicalRationale: `${names(cyp3a4Inhibitors)} inhibits CYP3A4 breakdown of ${names(cypStatins)}, elevating statin blood concentrations and increasing myopathy/rhabdomyolysis risk.`,
      recommendedAction:
        'Ask your doctor or pharmacist whether to temporarily pause the statin during an antibiotic course, cap the statin dose, or switch to a non-CYP3A4 statin (e.g., Rosuvastatin/Pravastatin).',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_STATIN_CYP3A4',
    });
  }

  // 2H: Non-DHP CCB (Verapamil / Diltiazem) + Beta-Blocker (Severe Bradycardia / AV Block)
  const nonDhpCcb = byClass('ccb_non_dhp');
  const betaBlockers = byClass('beta_blocker');
  if (nonDhpCcb.length > 0 && betaBlockers.length > 0) {
    const group = [...nonDhpCcb, ...betaBlockers];
    markFlag(group, 'Slow pulse / AV block risk');
    alerts.push({
      id: 'alert-ccb-betablocker',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Heart Rate & AV Block Risk (Verapamil/Diltiazem + Beta-Blocker)',
      clinicalRationale: `Both ${names(nonDhpCcb)} and ${names(betaBlockers)} slow cardiac electrical conduction and contractility, risking severe bradycardia, heart block, or fainting.`,
      recommendedAction:
        'Confirm this combination with your cardiologist and monitor resting heart rate; seek prompt care for severe dizziness or fainting.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_NONDHP_CCB_BETABLOCKER',
    });
  }

  // 2I: QT Interval Prolongation Stack (>= 2 QT-prolonging medicines)
  const qtDrugs = byTag('qt_prolonging');
  if (qtDrugs.length >= 2) {
    markFlag(qtDrugs, 'QT arrhythmia risk');
    alerts.push({
      id: 'alert-qt-stack',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Additive Heart Rhythm (QT Prolongation) Risk',
      clinicalRationale: `Taking multiple QT-prolonging medicines (${names(qtDrugs)}) together increases risk of serious cardiac arrhythmia (Torsades de Pointes), especially if potassium or magnesium is low.`,
      recommendedAction:
        'Ask your doctor or pharmacist whether one medicine can be swapped to a non-QT-prolonging alternative or if an ECG/electrolyte check is advised.',
      involvedItems: involvedLabels(qtDrugs),
      ruleId: 'RX_QT_PROLONGATION_STACK',
    });
  }

  // 2J: Serotonin Syndrome & Seizure Risk (SSRI/SNRI + Tramadol)
  const ssriSnri = byClass('ssri', 'snri');
  const tramadol = byClass('opioid_serotonergic');
  if (ssriSnri.length > 0 && tramadol.length > 0) {
    const group = [...ssriSnri, ...tramadol];
    markFlag(group, 'Serotonin & seizure risk');
    alerts.push({
      id: 'alert-serotonin-tramadol',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Serotonin Syndrome & Seizure Risk (Antidepressant + Tramadol)',
      clinicalRationale: `Combining ${names(ssriSnri)} with ${names(tramadol)} elevates central serotonin and lowers seizure threshold, risking agitation, tremor, rapid pulse, fever, or seizures.`,
      recommendedAction:
        'Ask your physician about an alternative non-serotonergic pain reliever; seek urgent care if confusion, shivering, muscle stiffness, or high fever develops.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_SEROTONIN_TRAMADOL',
    });
  }

  // 2K: Opioid + Benzodiazepine / Gabapentinoid (CNS & Respiratory Depression)
  const opioids = byTag('opioid');
  const sedatives = byClass('benzodiazepine', 'sedative_z_drug', 'gabapentinoid');
  if (opioids.length > 0 && sedatives.length > 0) {
    const group = [...opioids, ...sedatives];
    markFlag(group, 'Excessive sedation risk');
    alerts.push({
      id: 'alert-cns-depression',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Additive Sedation & Breathing Depression Risk',
      clinicalRationale: `Combining ${names(opioids)} with ${names(sedatives)} amplifies central nervous system depression, raising fall, extreme drowsiness, and breathing-slowdown risks.`,
      recommendedAction:
        'Avoid driving until reviewed by your doctor; confirm whether both are strictly necessary at the lowest effective doses.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_OPIOID_SEDATIVE_CNS',
    });
  }

  // 2L: NSAID + Lithium or Methotrexate (Severe Renal Clearance Toxicity)
  const lithiumOrMtx = byClass('mood_stabilizer_lithium', 'dmard_mtx');
  if (nsaids.length > 0 && lithiumOrMtx.length > 0) {
    const group = [...nsaids, ...lithiumOrMtx];
    markFlag(group, 'Reduced renal clearance');
    alerts.push({
      id: 'alert-nsaid-lithium-mtx',
      severity: 'major',
      category: 'drug_interaction',
      title: `Toxicity Warning: NSAID + ${names(lithiumOrMtx)}`,
      clinicalRationale: `${names(nsaids)} reduces kidney elimination of ${names(lithiumOrMtx)}, risking serious drug accumulation and systemic toxicity.`,
      recommendedAction:
        'Avoid OTC NSAID painkillers and consult your prescribing specialist before combining these medicines.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_NSAID_LITHIUM_MTX',
    });
  }

  // 2M: Digoxin + Amiodarone / Verapamil / Clarithromycin (Digoxin Toxicity)
  const digoxin = byClass('cardiac_glycoside');
  const pgpInhibitors = byTag('pgp_inhibitor');
  if (digoxin.length > 0 && pgpInhibitors.length > 0) {
    const group = [...digoxin, ...pgpInhibitors];
    markFlag(group, 'Digoxin toxicity risk');
    alerts.push({
      id: 'alert-digoxin-pgp',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Elevated Digoxin Toxicity Risk',
      clinicalRationale: `${names(pgpInhibitors)} inhibits P-gp elimination of ${names(digoxin)}, which can double blood digoxin levels and cause nausea, visual changes, or dangerous slow/irregular heartbeats.`,
      recommendedAction:
        'Ask your cardiologist whether your digoxin dose needs reduction and when to check a serum digoxin level.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_DIGOXIN_PGP_TOXICITY',
    });
  }

  // 2N: Carbamazepine (Potent CYP3A4 / P-gp Inducer) + Anticoagulants / CYP3A4 Statins / CCBs
  const inducers = byClass('anticonvulsant_inducer');
  const inducerAnticoags = byTag('anticoagulant');
  const inducerCardioTargets = byClass('statin_cyp3a4', 'ccb_dhp', 'ccb_non_dhp');
  if (inducers.length > 0 && inducerAnticoags.length > 0) {
    const group = [...inducers, ...inducerAnticoags];
    markFlag(group, 'CRITICAL: Anticoagulant failure risk');
    alerts.push({
      id: 'alert-carbamazepine-anticoag',
      severity: 'critical',
      category: 'drug_interaction',
      title: 'CRITICAL: Anticoagulant Loss of Protection (Carbamazepine Enzyme Induction)',
      clinicalRationale: `${names(inducers)} strongly induces CYP3A4 and P-gp enzymes, rapidly clearing ${names(inducerAnticoags)} and causing blood-thinner treatment failure (high stroke / clot risk).`,
      recommendedAction:
        'Contact your neurologist and cardiologist urgently — DOACs (Eliquis, Xarelto, Pradaxa) are generally contraindicated with Carbamazepine, and Warfarin requires close INR monitoring.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_CARBAMAZEPINE_INDUCER',
    });
  } else if (inducers.length > 0 && inducerCardioTargets.length > 0) {
    const group = [...inducers, ...inducerCardioTargets];
    markFlag(group, 'Reduced efficacy (CYP3A4 induction)');
    alerts.push({
      id: 'alert-carbamazepine-cyp3a4',
      severity: 'major',
      category: 'drug_interaction',
      title: 'Reduced Medication Effectiveness (Carbamazepine CYP3A4 Induction)',
      clinicalRationale: `${names(inducers)} accelerates liver breakdown of ${names(inducerCardioTargets)}, significantly lowering its blood levels and clinical benefit.`,
      recommendedAction:
        'Review with your prescribing physician whether a non-CYP3A4 alternative or dose adjustment is needed.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_CARBAMAZEPINE_INDUCER',
    });
  }

  // =========================================================================
  // 3. ABSORPTION & TIMING SEPARATION RULES (Auto-Scheduling!)
  // =========================================================================

  // 3A: Levothyroxine + Polyvalent Cations (Calcium, Iron, Magnesium, Antacids)
  const thyroid = byClass('thyroid_hormone');
  const cations = byTag('polyvalent_cation');
  if (thyroid.length > 0 && cations.length > 0) {
    const group = [...thyroid, ...cations];
    for (const c of cations) {
      if (c.evaluated.slots.includes('morning')) {
        c.evaluated.slots = ['afternoon'];
        c.evaluated.timingInstruction =
          'Moved to Lunch/Afternoon: keep at least 4 hours apart from Levothyroxine (Euthyrox) so thyroid absorption is not blocked.';
      }
    }
    markFlag(group, 'Separate by >= 4 hours');
    alerts.push({
      id: 'alert-thyroid-separation',
      severity: 'moderate',
      category: 'timing_conflict',
      title: 'Medication Timing Conflict: Thyroid & Mineral/Antacid',
      clinicalRationale: `${names(cations)} binds ${names(thyroid)} in the gut and can reduce thyroid hormone absorption by 20–40%.`,
      recommendedAction:
        'Take Levothyroxine first thing in the morning with plain water (30–60 min before breakfast), and take Calcium, Iron, Magnesium, or Antacids at lunch or dinner — at least 4 hours later.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_LEVOTHYROXINE_CHELATION',
    });
  }

  // 3B: Fluoroquinolone / Doxycycline + Polyvalent Cations (Chelation blocks antibiotic!)
  const chelatedAbx = byTag('chelated_antibiotic');
  if (chelatedAbx.length > 0 && cations.length > 0) {
    const group = [...chelatedAbx, ...cations];
    markFlag(group, 'Separate 2–6h from minerals');
    alerts.push({
      id: 'alert-abx-chelation',
      severity: 'moderate',
      category: 'timing_conflict',
      title: 'Antibiotic Absorption Blocked by Minerals / Antacids',
      clinicalRationale: `${names(cations)} chelates ${names(chelatedAbx)} in the stomach, sharply reducing antibiotic blood levels and risking treatment failure.`,
      recommendedAction:
        'Take the antibiotic at least 2 hours BEFORE or 4–6 hours AFTER Calcium, Iron, Magnesium, Zinc, dairy, or antacids (Maalox/Gaviscon).',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_ANTIBIOTIC_CATION_CHELATION',
    });
  }

  // 3C: Bisphosphonate (Alendronate / Fosamax) + Polyvalent Cations (Chelation blocks bone absorption!)
  const bisphosphonates = byClass('bisphosphonate');
  if (bisphosphonates.length > 0 && cations.length > 0) {
    const group = [...bisphosphonates, ...cations];
    for (const c of cations) {
      if (c.evaluated.slots.includes('morning')) {
        c.evaluated.slots = ['afternoon'];
        c.evaluated.timingInstruction =
          'Moved to Lunch/Afternoon: separate from Alendronate (Fosamax) so calcium/minerals do not block bone medication absorption.';
      }
    }
    markFlag(group, 'Separate from minerals & food');
    alerts.push({
      id: 'alert-bisphosphonate-chelation',
      severity: 'moderate',
      category: 'timing_conflict',
      title: 'Bone Medicine Absorption Blocked by Minerals / Antacids',
      clinicalRationale: `${names(cations)} binds ${names(bisphosphonates)} in the stomach and prevents almost all absorption into bone.`,
      recommendedAction:
        'Take Alendronate first thing on waking with a full glass of plain tap/bottled water, stay upright >= 30 minutes, and take Calcium, Iron, Magnesium, or Antacids later at lunch or dinner.',
      involvedItems: involvedLabels(group),
      ruleId: 'RX_BISPHOSPHONATE_CHELATION',
    });
  }

  // =========================================================================
  // 4. DUPLICATE THERAPY CHECKS
  // =========================================================================
  const duplicateCheckClasses: Array<{ cls: string[]; label: string; id: string }> = [
    { cls: ['nsaid'], label: 'NSAID painkillers', id: 'nsaid' },
    { cls: ['analgesic_paracetamol'], label: 'Paracetamol-containing products', id: 'paracetamol' },
    { cls: ['biguanide'], label: 'Metformin-containing diabetes products', id: 'biguanide' },
    { cls: ['arb'], label: 'ARB blood pressure medicines', id: 'arb' },
    { cls: ['ace_inhibitor'], label: 'ACE inhibitor blood pressure medicines', id: 'acei' },
    { cls: ['statin_cyp3a4', 'statin'], label: 'Cholesterol statins', id: 'statin' },
    { cls: ['ppi_cyp2c19', 'ppi'], label: 'Proton pump inhibitor (PPI) acid reducers', id: 'ppi' },
    { cls: ['ssri', 'snri'], label: 'Serotonergic antidepressants', id: 'ssri' },
    { cls: ['sulfonylurea'], label: 'Sulfonylurea blood sugar pills', id: 'sulfonylurea' },
  ];

  for (const check of duplicateCheckClasses) {
    const group = byClass(...check.cls);
    if (group.length >= 2) {
      markFlag(group, 'Duplicate drug class');
      alerts.push({
        id: `alert-duplicate-${check.id}`,
        severity: 'major',
        category: 'duplicate_therapy',
        title: `Duplicate Therapy Detected (${check.label})`,
        clinicalRationale: `Two medicines from the same therapeutic class (${names(group)}) are listed together, increasing side-effect and overdose risk.`,
        recommendedAction:
          'Confirm with your pharmacist or doctor before taking both — one may have been intended to replace the other.',
        involvedItems: involvedLabels(group),
        ruleId: `RX_DUPLICATE_${check.id.toUpperCase()}`,
      });
    }
  }

  // =========================================================================
  // 5. CROSS-DOMAIN LAB + MEDICATION GUARDRAILS (MD + BME Specialty Layer!)
  // =========================================================================
  const egfr = evaluatedBiomarkers.find((b) => b.canonicalId === 'egfr');
  const potassium = evaluatedBiomarkers.find((b) => b.canonicalId === 'potassium');
  const alt = evaluatedBiomarkers.find((b) => b.canonicalId === 'alt');
  const glucose = evaluatedBiomarkers.find((b) => b.canonicalId === 'glucose_fasting');
  const inr = evaluatedBiomarkers.find((b) => b.canonicalId === 'inr');
  const ck = evaluatedBiomarkers.find((b) => b.canonicalId === 'ck');
  const bicarbonate = evaluatedBiomarkers.find((b) => b.canonicalId === 'bicarbonate');

  // 5A: Metformin + Low eGFR
  const metformin = byClass('biguanide');
  if (metformin.length > 0 && egfr && egfr.siValue < 45) {
    markFlag(metformin, 'Renal dose review');
    alerts.push({
      id: 'alert-metformin-renal',
      severity: egfr.siValue < 30 ? 'critical' : 'major',
      category: 'renal_caution',
      title:
        egfr.siValue < 30
          ? 'Metformin Renal Contraindication Alert (eGFR < 30)'
          : 'Metformin Kidney Dose Review Needed (eGFR < 45)',
      clinicalRationale: `Current eGFR is ${egfr.siValue} ${egfr.siUnit}. Reduced kidney clearance increases the rare but serious risk of metformin-associated lactic acidosis.`,
      recommendedAction:
        'Promptly review your Metformin dose with your physician before taking further doses.',
      involvedItems: [...metformin.map((m) => m.evaluated.brandName), `eGFR (${egfr.siValue} ${egfr.siUnit})`],
      ruleId: 'CROSS_METFORMIN_EGFR',
    });
  }

  // 5B: NSAID + Reduced eGFR (< 60)
  if (nsaids.length > 0 && egfr && egfr.siValue < 60 && alerts.every((a) => a.ruleId !== 'RX_TRIPLE_WHAMMY_AKI')) {
    markFlag(nsaids, 'Avoid NSAID in CKD/low eGFR');
    alerts.push({
      id: 'alert-nsaid-renal',
      severity: 'major',
      category: 'renal_caution',
      title: `NSAID Kidney Caution (eGFR ${egfr.siValue} < 60)`,
      clinicalRationale: `${names(nsaids)} can further reduce kidney blood flow when eGFR is already reduced (${egfr.siValue} ${egfr.siUnit}).`,
      recommendedAction:
        'Consult your physician or pharmacist for a kidney-safer pain alternative.',
      involvedItems: [...nsaids.map((m) => m.evaluated.brandName), `eGFR (${egfr.siValue} ${egfr.siUnit})`],
      ruleId: 'CROSS_NSAID_EGFR',
    });
  }

  // 5C: Potassium-raising meds + Elevated Potassium (>= 5.5)
  const kRaising = byTag('potassium_raising');
  if (kRaising.length > 0 && potassium && potassium.siValue >= 5.5) {
    markFlag(kRaising, 'Review with high K+');
    alerts.push({
      id: 'alert-meds-high-potassium',
      severity: potassium.siValue >= 6.0 ? 'critical' : 'major',
      category: 'renal_caution',
      title: `Potassium-Raising Medicine(s) Active During High K+ (${potassium.siValue} mmol/L)`,
      clinicalRationale: `${names(kRaising)} can keep blood potassium elevated while your serum potassium is already ${potassium.siValue} mmol/L.`,
      recommendedAction:
        'Share this full medication list immediately with your evaluating physician so they can adjust therapy safely.',
      involvedItems: [...kRaising.map((m) => m.evaluated.brandName), `Potassium (${potassium.siValue} mmol/L)`],
      ruleId: 'CROSS_K_RAISING_HYPERKALEMIA',
    });
  }

  // 5D: Statin + Markedly Elevated ALT (>= 120 U/L, ~3x ULN)
  const statins = byTag('statin');
  if (statins.length > 0 && alt && alt.siValue >= 120) {
    markFlag(statins, 'Liver enzyme review');
    alerts.push({
      id: 'alert-statin-alt',
      severity: 'major',
      category: 'renal_caution',
      title: `Statin Liver Enzyme Review (ALT ${alt.siValue} U/L > 3x Normal)`,
      clinicalRationale: `ALT is ${alt.siValue} U/L while taking ${names(statins)}. Marked transaminase elevation warrants physician review of statin therapy and other liver factors.`,
      recommendedAction:
        'Contact your physician to review liver function tests before continuing or adjusting your statin.',
      involvedItems: [...statins.map((m) => m.evaluated.brandName), `ALT (${alt.siValue} U/L)`],
      ruleId: 'CROSS_STATIN_ALT',
    });
  }

  // 5E: Nitrofurantoin + eGFR < 30
  const nitrofurantoin = byClass('nitrofurantoin');
  if (nitrofurantoin.length > 0 && egfr && egfr.siValue < 30) {
    markFlag(nitrofurantoin, 'Avoid if eGFR < 30');
    alerts.push({
      id: 'alert-nitrofurantoin-egfr',
      severity: 'major',
      category: 'renal_caution',
      title: 'Nitrofurantoin Not Recommended at eGFR < 30',
      clinicalRationale: `At eGFR ${egfr.siValue} ${egfr.siUnit}, ${names(nitrofurantoin)} does not reach effective urinary levels and raises nerve/lung toxicity risk.`,
      recommendedAction:
        'Ask your prescribing doctor for a kidney-appropriate UTI antibiotic alternative.',
      involvedItems: [...nitrofurantoin.map((m) => m.evaluated.brandName), `eGFR (${egfr.siValue} ${egfr.siUnit})`],
      ruleId: 'CROSS_NITROFURANTOIN_EGFR',
    });
  }

  // 5F: Sulfonylurea / Insulin + Low Fasting Glucose (< 3.9 mmol/L)
  const hypoMeds = byTag('hypoglycemia_risk');
  if (hypoMeds.length > 0 && glucose && glucose.siValue < 3.9) {
    markFlag(hypoMeds, 'Hypoglycemia risk');
    alerts.push({
      id: 'alert-hypoglycemia-meds',
      severity: glucose.siValue <= 3.0 ? 'critical' : 'major',
      category: 'renal_caution',
      title: `Low Blood Sugar Alert With ${names(hypoMeds)}`,
      clinicalRationale: `Fasting glucose is low (${glucose.siValue} mmol/L) while taking ${names(hypoMeds)}, which actively lowers blood sugar.`,
      recommendedAction:
        'Review your diabetes dosing promptly with your physician (especially if fasting or reducing meal sizes).',
      involvedItems: [...hypoMeds.map((m) => m.evaluated.brandName), `Glucose (${glucose.siValue} mmol/L)`],
      ruleId: 'CROSS_HYPOGLYCEMIA_MEDS',
    });
  }

  // 5G: Warfarin + Out-of-Range INR (Supratherapeutic bleed risk or Subtherapeutic clot risk)
  if (warfarin.length > 0 && inr) {
    if (inr.siValue >= 5.0) {
      markFlag(warfarin, 'CRITICAL: Supratherapeutic INR');
      alerts.push({
        id: 'alert-warfarin-inr-critical',
        severity: 'critical',
        category: 'renal_caution',
        title: `CRITICAL: Supratherapeutic Warfarin INR (${inr.siValue}) — Major Bleed Risk`,
        clinicalRationale: `INR is ${inr.siValue} while taking ${names(warfarin)}, sharply raising the risk of spontaneous internal or intracranial hemorrhage.`,
        recommendedAction:
          'Hold the next Warfarin dose and contact your anticoagulation clinic or Emergency Department immediately (call 998 if any active bleeding, dark stools, or severe headache).',
        involvedItems: [...warfarin.map((m) => m.evaluated.brandName), `INR (${inr.siValue})`],
        emergencyNumber: '998',
        ruleId: 'CROSS_WARFARIN_INR',
      });
    } else if (inr.siValue > 3.5) {
      markFlag(warfarin, 'Elevated Warfarin INR');
      alerts.push({
        id: 'alert-warfarin-inr-high',
        severity: 'major',
        category: 'renal_caution',
        title: `Elevated Warfarin INR (${inr.siValue}) — Dose Review Needed`,
        clinicalRationale: `INR is ${inr.siValue} (above the typical 2.0–3.0 or 2.5–3.5 therapeutic range) while taking ${names(warfarin)}, increasing bleeding risk.`,
        recommendedAction:
          'Contact your anticoagulation clinic or physician promptly to adjust your Warfarin dose and schedule a repeat INR.',
        involvedItems: [...warfarin.map((m) => m.evaluated.brandName), `INR (${inr.siValue})`],
        ruleId: 'CROSS_WARFARIN_INR',
      });
    } else if (inr.siValue < 2.0) {
      markFlag(warfarin, 'Subtherapeutic Warfarin INR');
      alerts.push({
        id: 'alert-warfarin-inr-low',
        severity: 'major',
        category: 'renal_caution',
        title: `Subtherapeutic Warfarin INR (${inr.siValue}) — Reduced Clot Protection`,
        clinicalRationale: `INR is ${inr.siValue} (below the standard >= 2.0 therapeutic target) while on ${names(warfarin)}, which may reduce protection against blood clots or stroke.`,
        recommendedAction:
          'Contact your anticoagulation clinic or cardiologist to review missed doses, Vitamin K intake, or drug interactions.',
        involvedItems: [...warfarin.map((m) => m.evaluated.brandName), `INR (${inr.siValue})`],
        ruleId: 'CROSS_WARFARIN_INR',
      });
    }
  }

  // 5H: Statin + Markedly Elevated Creatine Kinase (CK >= 1,000 U/L -> Myopathy / Rhabdomyolysis)
  if (statins.length > 0 && ck && ck.siValue >= 1000) {
    const isRhabdo = ck.siValue >= 5000;
    markFlag(statins, isRhabdo ? 'CRITICAL: Rhabdomyolysis alert' : 'Statin myopathy review');
    alerts.push({
      id: 'alert-statin-ck',
      severity: isRhabdo ? 'critical' : 'major',
      category: 'renal_caution',
      title: isRhabdo
        ? `CRITICAL: Statin Rhabdomyolysis Risk (CK ${ck.siValue} U/L)`
        : `Statin Muscle Injury Alert (CK ${ck.siValue} U/L > 5× Normal)`,
      clinicalRationale: `Creatine Kinase (CK) is markedly elevated (${ck.siValue} U/L) while taking ${names(statins)}, raising concern for statin-induced myopathy or muscle breakdown.`,
      recommendedAction: isRhabdo
        ? 'Pause the statin and seek emergency medical care immediately for IV hydration and kidney monitoring (call 998 if dark tea-colored urine or severe weakness).'
        : 'Contact your physician promptly before taking further statin doses to evaluate muscle symptoms and renal function.',
      involvedItems: [...statins.map((m) => m.evaluated.brandName), `CK (${ck.siValue} U/L)`],
      emergencyNumber: isRhabdo ? '998' : undefined,
      ruleId: 'CROSS_STATIN_CK',
    });
  }

  // 5I: Metformin + Low Bicarbonate (HCO3- <= 18 mmol/L -> Lactic Acidosis / MALA Screen)
  if (metformin.length > 0 && bicarbonate && bicarbonate.siValue <= 18) {
    const isCriticalAcidosis = bicarbonate.siValue <= 14;
    markFlag(metformin, 'Acidosis / MALA screen');
    alerts.push({
      id: 'alert-metformin-acidosis',
      severity: isCriticalAcidosis ? 'critical' : 'major',
      category: 'renal_caution',
      title: isCriticalAcidosis
        ? `CRITICAL: Severe Acidosis With Metformin (HCO3- ${bicarbonate.siValue} mmol/L)`
        : `Low Bicarbonate With Metformin (HCO3- ${bicarbonate.siValue} mmol/L)`,
      clinicalRationale: `Serum bicarbonate is low (${bicarbonate.siValue} mmol/L) while taking ${names(metformin)}, warranting urgent evaluation to rule out Metformin-Associated Lactic Acidosis (MALA) or DKA.`,
      recommendedAction: isCriticalAcidosis
        ? 'Hold Metformin and seek emergency medical evaluation immediately (call 998 if rapid breathing, vomiting, or confusion).'
        : 'Contact your physician promptly to review your acid-base status and kidney function before continuing Metformin.',
      involvedItems: [...metformin.map((m) => m.evaluated.brandName), `Bicarbonate (${bicarbonate.siValue} mmol/L)`],
      emergencyNumber: isCriticalAcidosis ? '998' : undefined,
      ruleId: 'CROSS_METFORMIN_ACIDOSIS',
    });
  }

  // =========================================================================
  // 6. PEDIATRIC MEDICATION SAFETY GUARDRAILS (age < 18)
  // =========================================================================
  if (patientAge < 18) {
    // 6A: Aspirin in children/adolescents < 16y -> Reye's Syndrome
    const aspirin = entries.filter((e) => e.evaluated.genericName.toLowerCase().includes('aspirin'));
    if (patientAge < 16 && aspirin.length > 0) {
      markFlag(aspirin, "PEDIATRIC: Reye's syndrome risk");
      alerts.push({
        id: 'alert-ped-aspirin-reyes',
        severity: 'critical',
        category: 'drug_interaction',
        title: "PEDIATRIC SAFETY ALERT: Aspirin & Reye's Syndrome Risk (< 16y)",
        clinicalRationale: `${names(aspirin)} should generally NOT be given to children or adolescents under 16 for fever or viral illness because of rare but life-threatening Reye's syndrome (brain and liver swelling).`,
        recommendedAction:
          'Confirm immediately with a pediatrician before giving Aspirin — only use if specifically prescribed by a pediatric specialist (e.g., Kawasaki disease).',
        involvedItems: involvedLabels(aspirin),
        ruleId: 'PED_ASPIRIN_REYES',
      });
    }

    // 6B: Doxycycline / Tetracyclines in young children < 8y -> Tooth enamel staining
    const tetracyclines = byClass('tetracycline');
    if (patientAge < 8 && tetracyclines.length > 0) {
      markFlag(tetracyclines, 'PEDIATRIC (<8y): Enamel staining caution');
      alerts.push({
        id: 'alert-ped-tetracycline',
        severity: 'major',
        category: 'drug_interaction',
        title: 'Pediatric Dental Caution: Tetracycline / Doxycycline Under Age 8',
        clinicalRationale: `${names(tetracyclines)} can bind developing teeth in children under 8 years old and cause permanent enamel discoloration unless clinically essential.`,
        recommendedAction:
          'Confirm with your pediatrician or pharmacist whether a pediatric-preferred antibiotic alternative is available.',
        involvedItems: involvedLabels(tetracyclines),
        ruleId: 'PED_TETRACYCLINE_UNDER8',
      });
    }

    // 6C: Fluoroquinolones in < 18y -> Pediatric cartilage/tendon caution
    const fluoroquinolones = byClass('fluoroquinolone');
    if (fluoroquinolones.length > 0) {
      markFlag(fluoroquinolones, 'PEDIATRIC (<18y): Joint/tendon caution');
      alerts.push({
        id: 'alert-ped-fluoroquinolone',
        severity: 'major',
        category: 'drug_interaction',
        title: 'Pediatric Caution: Fluoroquinolone Antibiotic (< 18y)',
        clinicalRationale: `${names(fluoroquinolones)} carries a pediatric musculoskeletal (cartilage/tendon) precaution and is typically reserved only when no safer pediatric antibiotic exists.`,
        recommendedAction:
          'Verify this prescription directly with your pediatrician before starting.',
        involvedItems: involvedLabels(fluoroquinolones),
        ruleId: 'PED_FLUOROQUINOLONE',
      });
    }
  }

  // =========================================================================
  // 7. PREGNANCY & BREASTFEEDING SAFETY GUARDRAILS (ACOG / FDA / UKTIS)
  // =========================================================================
  if (safetyCtx.isPregnant) {
    // 7A: Absolute Teratogens / Pregnancy Contraindicated (Category X / Fetotoxic RAAS / Warfarin)
    const highRiskTeratogens = dedupe([
      ...byClass('dmard_mtx', 'retinoid_teratogen', 'valproate', 'anticoagulant_vka', 'ace_inhibitor', 'arb', 'arni'),
      ...byTag('teratogen_x'),
    ]);
    if (highRiskTeratogens.length > 0) {
      markFlag(highRiskTeratogens, 'CONTRAINDICATED IN PREGNANCY');
      alerts.push({
        id: 'alert-pregnancy-teratogen-critical',
        severity: 'critical',
        category: 'pregnancy_lactation',
        title: `PREGNANCY CONTRAINDICATION: High-Risk Fetal / Teratogen Alert (${names(highRiskTeratogens)})`,
        clinicalRationale: `${names(highRiskTeratogens)} is contraindicated during pregnancy due to major risks of birth defects, fetal kidney injury (RAAS blockers), or fetal bleeding (Warfarin).`,
        recommendedAction:
          'Do NOT start or continue without urgent OB-GYN / prescribing physician review — ask immediately about pregnancy-safe alternatives (never stop antiseizure or heart medications without physician guidance).',
        involvedItems: involvedLabels(highRiskTeratogens),
        ruleId: 'PREG_TERATOGEN_CONTRAINDICATED',
      });
    }

    // 7B: Major Pregnancy Caution (Statins, NSAIDs, Tetracyclines, Fluoroquinolones, Carbimazole, Lithium)
    const pregCaution = dedupe([
      ...byTag('statin'),
      ...byClass('nsaid', 'tetracycline', 'fluoroquinolone', 'antithyroid', 'mood_stabilizer_lithium'),
    ]);
    if (pregCaution.length > 0) {
      markFlag(pregCaution, 'Pregnancy caution — OB-GYN review');
      alerts.push({
        id: 'alert-pregnancy-fetal-caution',
        severity: 'major',
        category: 'pregnancy_lactation',
        title: `Pregnancy Safety Review Needed: ${names(pregCaution)}`,
        clinicalRationale: `${names(pregCaution)} carries documented fetal precautions during pregnancy (e.g., NSAIDs after 20 weeks risk premature ductus arteriosus closure and low amniotic fluid; tetracyclines affect bone/teeth; statins and Carbimazole require specialist review).`,
        recommendedAction:
          'Confirm with your OB-GYN before taking these medications during pregnancy; ask about pregnancy-safe substitutes.',
        involvedItems: involvedLabels(pregCaution),
        ruleId: 'PREG_FETAL_CAUTION',
      });
    }
  }

  if (safetyCtx.isBreastfeeding) {
    const lactationAvoid = dedupe([
      ...byClass(
        'dmard_mtx',
        'retinoid_teratogen',
        'mood_stabilizer_lithium',
        'antiarrhythmic',
        'opioid_serotonergic',
        'fluoroquinolone',
        'benzodiazepine',
      ),
      ...byTag('teratogen_x'),
    ]);
    if (lactationAvoid.length > 0) {
      markFlag(lactationAvoid, 'Breastfeeding caution');
      alerts.push({
        id: 'alert-lactation-safety',
        severity: 'major',
        category: 'pregnancy_lactation',
        title: `Breastfeeding Safety Warning: ${names(lactationAvoid)}`,
        clinicalRationale: `${names(lactationAvoid)} passes into breast milk and can cause infant sedation, breathing risk (Tramadol), thyroid/cardiac effects (Amiodarone), or infant toxicity.`,
        recommendedAction:
          'Consult your OB-GYN or pediatrician before nursing while taking these medications so they can select a lactation-compatible alternative.',
        involvedItems: involvedLabels(lactationAvoid),
        ruleId: 'LACTATION_SAFETY_CAUTION',
      });
    }
  }

  // =========================================================================
  // 8. DRUG ALLERGY & CROSS-REACTIVITY GUARDRAILS
  // =========================================================================
  const allergies = new Set<DrugAllergyClass>(safetyCtx.allergies || []);

  if (allergies.has('penicillin')) {
    const penicillins = byClass('penicillin_antibiotic');
    if (penicillins.length > 0) {
      markFlag(penicillins, 'ALLERGY MATCH: Penicillin');
      alerts.push({
        id: 'alert-allergy-penicillin-direct',
        severity: 'critical',
        category: 'drug_allergy',
        title: `DRUG ALLERGY ALERT: Penicillin Antibiotic Prescribed (${names(penicillins)})`,
        clinicalRationale: `Your profile lists a Penicillin allergy and ${names(penicillins)} belongs directly to the penicillin family, risking hives, swelling, or life-threatening anaphylaxis.`,
        recommendedAction:
          'Do NOT take this antibiotic. Contact your doctor or pharmacist immediately for a non-penicillin alternative. If already taken with throat tightness, hives, or wheezing, call 998.',
        involvedItems: involvedLabels(penicillins),
        emergencyNumber: '998',
        ruleId: 'ALLERGY_PENICILLIN_DIRECT',
      });
    }

    const cephalosporins = byClass('cephalosporin');
    if (cephalosporins.length > 0) {
      markFlag(cephalosporins, 'Penicillin allergy cross-check');
      alerts.push({
        id: 'alert-allergy-penicillin-ceph-cross',
        severity: 'major',
        category: 'drug_allergy',
        title: `Penicillin Allergy Cross-Reactivity Check: ${names(cephalosporins)}`,
        clinicalRationale: `${names(cephalosporins)} is a beta-lactam cephalosporin. While many penicillin-allergic patients tolerate dissimilar side-chain cephalosporins, patients with severe anaphylaxis require explicit physician/pharmacist verification.`,
        recommendedAction:
          'Confirm your exact prior penicillin reaction with your doctor or pharmacist before taking this cephalosporin.',
        involvedItems: involvedLabels(cephalosporins),
        ruleId: 'ALLERGY_PENICILLIN_CEPH_CROSS',
      });
    }
  }

  if (allergies.has('sulfa')) {
    const sulfaAbx = byClass('sulfonamide_antibiotic');
    if (sulfaAbx.length > 0) {
      markFlag(sulfaAbx, 'ALLERGY MATCH: Sulfa antibiotic');
      alerts.push({
        id: 'alert-allergy-sulfa-direct',
        severity: 'critical',
        category: 'drug_allergy',
        title: `DRUG ALLERGY ALERT: Sulfonamide Antibiotic (${names(sulfaAbx)})`,
        clinicalRationale: `Your profile lists a Sulfa allergy and ${names(sulfaAbx)} is a sulfonamide antibiotic carrying high risk of severe skin reaction or anaphylaxis.`,
        recommendedAction:
          'Do NOT take this medication. Contact your prescribing physician immediately for a non-sulfa antibiotic. Call 998 if rash, blistering, or breathing trouble develops.',
        involvedItems: involvedLabels(sulfaAbx),
        emergencyNumber: '998',
        ruleId: 'ALLERGY_SULFA_DIRECT',
      });
    }

    const sulfaNonAbx = dedupe([
      ...byClass('loop_diuretic', 'thiazide_diuretic', 'sulfonylurea'),
      ...entries.filter((e) => e.evaluated.genericName.toLowerCase().includes('celecoxib')),
    ]);
    if (sulfaNonAbx.length > 0) {
      markFlag(sulfaNonAbx, 'Sulfa non-antibiotic advisory');
      alerts.push({
        id: 'alert-allergy-sulfa-cross',
        severity: 'moderate',
        category: 'drug_allergy',
        title: `Sulfa Allergy Note (Low Cross-Reactivity): ${names(sulfaNonAbx)}`,
        clinicalRationale: `${names(sulfaNonAbx)} contains a non-antibiotic sulfonamide group. Cross-reactivity with sulfa antibiotics is generally low, EXCEPT in patients with prior severe blistering reactions (SJS/TEN).`,
        recommendedAction:
          'Let your pharmacist know whether your sulfa allergy was mild rash or severe reaction before starting.',
        involvedItems: involvedLabels(sulfaNonAbx),
        ruleId: 'ALLERGY_SULFA_CROSS_ADVISORY',
      });
    }
  }

  if (allergies.has('nsaid') || allergies.has('aspirin')) {
    const nsaidOrAspirin = dedupe([
      ...byClass('nsaid'),
      ...entries.filter((e) => e.evaluated.genericName.toLowerCase().includes('aspirin')),
    ]);
    if (nsaidOrAspirin.length > 0) {
      markFlag(nsaidOrAspirin, 'ALLERGY MATCH: NSAID / Aspirin');
      alerts.push({
        id: 'alert-allergy-nsaid-aspirin',
        severity: 'critical',
        category: 'drug_allergy',
        title: `DRUG ALLERGY ALERT: NSAID / Aspirin Sensitivity (${names(nsaidOrAspirin)})`,
        clinicalRationale: `Your profile lists an NSAID/Aspirin allergy and ${names(nsaidOrAspirin)} inhibits COX-1/COX-2, risking bronchospasm, facial swelling, or severe allergic reaction.`,
        recommendedAction:
          'Do NOT take this medication without physician clearance. Ask about Paracetamol (Panadol) or non-NSAID alternatives. Call 998 if wheezing or swelling occurs.',
        involvedItems: involvedLabels(nsaidOrAspirin),
        emergencyNumber: '998',
        ruleId: 'ALLERGY_NSAID_ASPIRIN',
      });
    }
  }

  if (allergies.has('macrolide')) {
    const macrolides = byClass('macrolide', 'macrolide_cyp3a4_inhibitor');
    if (macrolides.length > 0) {
      markFlag(macrolides, 'ALLERGY MATCH: Macrolide');
      alerts.push({
        id: 'alert-allergy-macrolide',
        severity: 'critical',
        category: 'drug_allergy',
        title: `DRUG ALLERGY ALERT: Macrolide Antibiotic (${names(macrolides)})`,
        clinicalRationale: `Your profile lists a Macrolide allergy and ${names(macrolides)} belongs to the macrolide antibiotic class.`,
        recommendedAction: 'Do NOT take this antibiotic; ask your prescribing physician for a safe alternative.',
        involvedItems: involvedLabels(macrolides),
        emergencyNumber: '998',
        ruleId: 'ALLERGY_MACROLIDE',
      });
    }
  }

  if (allergies.has('fluoroquinolone')) {
    const fqs = byClass('fluoroquinolone');
    if (fqs.length > 0) {
      markFlag(fqs, 'ALLERGY MATCH: Fluoroquinolone');
      alerts.push({
        id: 'alert-allergy-fluoroquinolone',
        severity: 'critical',
        category: 'drug_allergy',
        title: `DRUG ALLERGY ALERT: Fluoroquinolone Antibiotic (${names(fqs)})`,
        clinicalRationale: `Your profile lists a Fluoroquinolone allergy and ${names(fqs)} is in the fluoroquinolone class.`,
        recommendedAction: 'Do NOT take this antibiotic; contact your doctor for an alternative class.',
        involvedItems: involvedLabels(fqs),
        emergencyNumber: '998',
        ruleId: 'ALLERGY_FLUOROQUINOLONE',
      });
    }
  }

  if (allergies.has('statin')) {
    const statinMatches = byTag('statin');
    if (statinMatches.length > 0) {
      markFlag(statinMatches, 'Statin intolerance/allergy noted');
      alerts.push({
        id: 'alert-allergy-statin',
        severity: 'major',
        category: 'drug_allergy',
        title: `Statin Intolerance / Allergy Review: ${names(statinMatches)}`,
        clinicalRationale: `Your profile flags a statin allergy or prior intolerance while ${names(statinMatches)} is listed on this prescription.`,
        recommendedAction:
          'Discuss prior statin muscle symptoms or allergic reactions with your doctor — non-statin options (e.g., Ezetimibe) or lower-dose alternatives may be safer.',
        involvedItems: involvedLabels(statinMatches),
        ruleId: 'ALLERGY_STATIN',
      });
    }
  }

  // =========================================================================
  // 9. AGS BEERS CRITERIA GERIATRIC SAFETY GUARDRAILS (Adults >= 65y)
  // =========================================================================
  if (patientAge >= 65) {
    // 9A: Benzodiazepines & Z-Drugs -> Falls, hip fracture, delirium
    const sedatives = byClass('benzodiazepine', 'sedative_z_drug');
    if (sedatives.length > 0) {
      markFlag(sedatives, 'BEERS >=65y: Fall & confusion risk');
      alerts.push({
        id: 'alert-beers-sedatives',
        severity: 'major',
        category: 'geriatric_beers',
        title: `Geriatric Safety (AGS Beers Criteria ≥65y): Sedative Fall Risk (${names(sedatives)})`,
        clinicalRationale: `In adults aged 65 and older (${patientAge}y), ${names(sedatives)} significantly increases the risk of nighttime falls, hip fractures, memory impairment, and delirium.`,
        recommendedAction:
          'Review with your physician before tapering (never stop long-term benzodiazepines abruptly without medical supervision) and ask about safer non-drug sleep or anxiety strategies.',
        involvedItems: involvedLabels(sedatives),
        ruleId: 'BEERS_BENZO_ZD_FALLS',
      });
    }

    // 9B: Glibenclamide (Glyburide) -> Prolonged severe hypoglycemia in older adults
    const glyburide = entries.filter((e) =>
      e.evaluated.genericName.toLowerCase().includes('glibenclamide'),
    );
    if (glyburide.length > 0) {
      markFlag(glyburide, 'BEERS >=65y: Severe low blood sugar risk');
      alerts.push({
        id: 'alert-beers-glyburide',
        severity: 'major',
        category: 'geriatric_beers',
        title: `Geriatric Safety (AGS Beers Criteria ≥65y): Avoid Glibenclamide (${names(glyburide)})`,
        clinicalRationale: `In older adults (${patientAge}y), ${names(glyburide)} carries a high risk of prolonged, severe low blood sugar (hypoglycemia) compared to shorter-acting or safer diabetes options.`,
        recommendedAction:
          'Ask your diabetes physician whether a safer older-adult option (such as DPP-4 inhibitor, SGLT2 inhibitor, or low-dose Gliclazide MR) is more appropriate.',
        involvedItems: involvedLabels(glyburide),
        ruleId: 'BEERS_GLYBURIDE_HYPO',
      });
    }

    // 9C: Systemic NSAIDs in >= 65y -> GI bleeding, ulcer, and AKI risk (if not already covered by Triple Whammy)
    const geriatricNsaids = byClass('nsaid');
    const alreadyHasNsaidMajorAlert = alerts.some(
      (a) => a.ruleId === 'RX_TRIPLE_WHAMMY' || a.ruleId === 'CROSS_NSAID_RENAL' || a.ruleId === 'ALLERGY_NSAID_ASPIRIN',
    );
    if (geriatricNsaids.length > 0 && !alreadyHasNsaidMajorAlert) {
      markFlag(geriatricNsaids, 'BEERS >=65y: GI bleed & kidney risk');
      alerts.push({
        id: 'alert-beers-nsaid',
        severity: 'major',
        category: 'geriatric_beers',
        title: `Geriatric Safety (AGS Beers Criteria ≥65y): Systemic NSAID Risk (${names(geriatricNsaids)})`,
        clinicalRationale: `In adults aged 65+ (${patientAge}y), regular systemic NSAIDs (${names(geriatricNsaids)}) elevate the risk of stomach bleeding, peptic ulcers, blood pressure spikes, and kidney injury.`,
        recommendedAction:
          'Ask your doctor if topical relief, Paracetamol, or adding stomach protection (PPI) is safer if pain therapy is required.',
        involvedItems: involvedLabels(geriatricNsaids),
        ruleId: 'BEERS_NSAID_GI_RENAL',
      });
    }
  }

  return {
    medications: entries.map((e) => e.evaluated),
    alerts,
  };
}
