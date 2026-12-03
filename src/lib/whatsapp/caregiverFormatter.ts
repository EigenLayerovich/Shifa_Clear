import { evaluateClinicalDocument } from '@/lib/clinical/engine';
import { redactClinicalPII } from '@/lib/clinical/piiRedactor';
import { parseClinicalTextDeterministically } from '@/lib/clinical/textParser';
import type { BiologicalSex, SupportedLanguage } from '@/lib/clinical/types';
import { isValidLanguage } from '@/lib/clinical/validation';

/**
 * Formats a concise, WhatsApp-ready caregiver safety reply (plain Markdown bold/bullets)
 * directly from ShifaClear's deterministic clinical verification engine.
 */
export function buildWhatsappCaregiverReply(
  rawMessage: string,
  opts?: { age?: number; sex?: BiologicalSex; language?: SupportedLanguage },
) {
  const scrubbed = redactClinicalPII(rawMessage);
  const extracted = parseClinicalTextDeterministically(scrubbed.sanitizedText);

  const age =
    typeof extracted.patientAgeYears === 'number'
      ? extracted.patientAgeYears
      : opts?.age ?? 45;
  const sex: BiologicalSex = extracted.patientSex ?? opts?.sex ?? 'male';
  const language: SupportedLanguage =
    opts?.language && isValidLanguage(opts.language) ? opts.language : 'en';

  if (extracted.biomarkers.length === 0 && extracted.medications.length === 0) {
    return {
      replyText: [
        '*ShifaClear UAE Caregiver Check*',
        'Send a lab snippet (e.g. "Potassium 6.3 mmol/L, Creatinine 228 umol/L") or UAE prescription list (e.g. "Euthyrox 50mcg OD, Caltrate 600mg OD, Cozaar 50mg OD") to receive an instant MD-validated safety check.',
        'Full dashboard & voice guide: https://shifa-clear.vercel.app',
      ].join('\n\n'),
      overallRisk: 'routine' as const,
      alertCount: 0,
      biomarkerCount: 0,
      medicationCount: 0,
      piiRedactedCount: scrubbed.redactionCount,
    };
  }

  const evaluation = evaluateClinicalDocument(extracted, {
    age,
    isPediatric: age < 18,
    sex,
    unitSystem: 'SI',
    language,
  });

  const lines: string[] = [];
  const riskHeader =
    evaluation.overallRisk === 'urgent'
      ? '*URGENT ALERT — ShifaClear UAE (Call 998 if symptomatic)*'
      : evaluation.overallRisk === 'attention'
        ? '*ShifaClear Caregiver Safety Check — Needs Doctor Review*'
        : '*ShifaClear Caregiver Safety Check — Within Verified Ranges*';

  lines.push(riskHeader);
  if (scrubbed.redactionCount > 0) {
    lines.push(`_Privacy: ${scrubbed.redactionCount} personal identifier(s) scrubbed automatically._`);
  }

  if (evaluation.alerts.length > 0) {
    lines.push('*Deterministic Safety Alerts (Non-LLM):*');
    for (const alert of evaluation.alerts.slice(0, 4)) {
      lines.push(`• *[${alert.severity.toUpperCase()}]* ${alert.title}\n  ↳ ${alert.recommendedAction}`);
    }
  }

  const abnormalLabs = evaluation.biomarkers.filter(
    (b) => b.status !== 'normal' && b.status !== 'unknown',
  );
  if (abnormalLabs.length > 0) {
    lines.push('*Flagged Labs (SI / US):*');
    for (const bio of abnormalLabs.slice(0, 6)) {
      lines.push(
        `• ${bio.displayName}: *${bio.siValue} ${bio.siUnit}* (${bio.usValue} ${bio.usUnit}) — ${bio.status.replace('_', ' ').toUpperCase()}`,
      );
    }
  }

  if (evaluation.medications.length > 0) {
    lines.push('*Medication Schedule Check:*');
    for (const med of evaluation.medications.slice(0, 6)) {
      const slotLabel = med.slots.join(' / ');
      lines.push(
        `• *${med.brandName}* (${med.genericName} ${med.dose}) — ${slotLabel}${med.safetyFlagSummary ? ` ⚠️ ${med.safetyFlagSummary}` : ''}`,
      );
    }
  }

  lines.push(
    'Open full 5-language guide, voice reader & printable fridge timetable: https://shifa-clear.vercel.app\n_MD-validated educational clarity — never diagnoses or modifies prescriptions. UAE Emergency: 998._',
  );

  return {
    replyText: lines.join('\n\n'),
    overallRisk: evaluation.overallRisk,
    alertCount: evaluation.alerts.length,
    biomarkerCount: evaluation.biomarkers.length,
    medicationCount: evaluation.medications.length,
    piiRedactedCount: scrubbed.redactionCount,
  };
}
