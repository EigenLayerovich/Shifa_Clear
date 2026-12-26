import { GoogleGenAI, Modality } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { resolveApiKey } from '@/lib/ai/gemini';
import type { SupportedLanguage, VerifiedClinicalEvaluation } from '@/lib/clinical/types';
import { isValidLanguage } from '@/lib/clinical/validation';
import { LANGUAGE_MAP } from '@/lib/i18n/uiStrings';
import { checkRateLimitDistributed, rateLimitHeaders } from '@/lib/security/rateLimit';

const LIVE_VOICE_MODEL = process.env.GEMINI_LIVE_MODEL || 'gemini-3.8-live';

function buildGroundedLiveInstruction(
  evaluation: VerifiedClinicalEvaluation,
  language: SupportedLanguage,
): string {
  const langMeta = LANGUAGE_MAP[language];
  const compact = {
    overallRisk: evaluation.overallRisk,
    patient: {
      age: evaluation.patientContext.age,
      sex: evaluation.patientContext.sex,
      allergies: evaluation.patientContext.allergies,
      isPregnant: evaluation.patientContext.isPregnant,
    },
    alerts: evaluation.alerts.map((a) => ({
      severity: a.severity,
      ruleId: a.ruleId,
      title: a.title,
      action: a.recommendedAction,
      emergencyNumber: a.emergencyNumber,
    })),
    biomarkers: evaluation.biomarkers.map((b) => ({
      name: b.displayName,
      si: `${b.siValue} ${b.siUnit}`,
      us: `${b.usValue} ${b.usUnit}`,
      status: b.status,
    })),
    medications: evaluation.medications.map((m) => ({
      brand: m.brandName,
      generic: m.genericName,
      dose: m.dose,
      slots: m.slots,
      timing: m.timingInstruction,
      safetyFlag: m.safetyFlagSummary,
    })),
  };

  return [
    `You are ShifaClear Live Voice Caregiver, a warm, calm, MD-validated clinical educator in the UAE.`,
    `Speak naturally and concisely (2 to 4 short sentences per turn) primarily in ${langMeta.englishLabel} (${langMeta.nativeLabel}), matching the patient's spoken language if they switch.`,
    `HARD SAFETY RULES:`,
    `1. Cite ONLY the verified lab values, statuses, medications, and alerts locked in the JSON below. NEVER invent numbers or reference ranges.`,
    `2. If overallRisk is "urgent" or any alert has emergencyNumber "998", clearly tell the patient to seek Emergency care or call 998 (UAE National Ambulance) immediately — NEVER reassure them to stay home.`,
    `3. NEVER diagnose diseases or instruct stopping/changing prescription doses independently — frame medication changes as exact questions for their doctor or pharmacist.`,
    ``,
    `LOCKED VERIFIED REPORT FACTS:`,
    JSON.stringify(compact),
  ].join('\n');
}

/**
 * Mints a single-use short-lived Gemini 3.8 Live ephemeral auth token server-side
 * (keeping GEMINI_API_KEY strictly off the browser) locked to the verified clinical report.
 */
export async function POST(req: NextRequest) {
  const rate = await checkRateLimitDistributed(req, 'live-token', 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many live voice session requests. Please wait a moment.' },
      { status: 429, headers: rateLimitHeaders(rate) },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body.' }, { status: 400 });
  }

  const language: SupportedLanguage = isValidLanguage(body.language) ? body.language : 'en';
  const evaluation =
    body.evaluation && typeof body.evaluation === 'object'
      ? (body.evaluation as VerifiedClinicalEvaluation)
      : undefined;

  if (!evaluation || !Array.isArray(evaluation.biomarkers) || !Array.isArray(evaluation.alerts)) {
    return NextResponse.json({ error: 'Verified clinical evaluation is required.' }, { status: 400 });
  }

  const apiKey = resolveApiKey(req.headers.get('x-gemini-api-key'));
  if (!apiKey || apiKey === '__VERTEX_AI_ADC__') {
    return NextResponse.json(
      {
        fallbackMode: 'push_to_talk',
        reason: 'Live ephemeral WebSocket requires an AI Studio GEMINI_API_KEY; using grounded Push-to-Talk Voice mode.',
      },
      { status: 200, headers: rateLimitHeaders(rate) },
    );
  }

  const systemInstruction = buildGroundedLiveInstruction(evaluation, language);

  try {
    const client = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1alpha',
    });

    const authToken = await client.authTokens.create({
      config: {
        uses: 1,
        liveConnectConstraints: {
          model: LIVE_VOICE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            systemInstruction: {
              parts: [{ text: systemInstruction }],
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        },
      },
    });

    if (!authToken?.name) {
      throw new Error('Ephemeral token creation returned empty token.');
    }

    return NextResponse.json(
      {
        token: authToken.name,
        model: LIVE_VOICE_MODEL,
        fallbackMode: null,
      },
      { headers: rateLimitHeaders(rate) },
    );
  } catch (err) {
    console.warn('[ShifaClear /api/live-token] Ephemeral token unavailable, falling back to Push-to-Talk:', err);
    return NextResponse.json(
      {
        fallbackMode: 'push_to_talk',
        reason: 'Gemini 3.8 Live ephemeral token unavailable on this key/region — seamlessly switched to grounded Push-to-Talk Voice mode.',
      },
      { status: 200, headers: rateLimitHeaders(rate) },
    );
  }
}
