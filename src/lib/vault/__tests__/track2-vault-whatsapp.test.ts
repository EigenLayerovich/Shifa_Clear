import { describe, expect, it } from 'vitest';
import { evaluateClinicalDocument } from '@/lib/clinical/engine';
import type { ShifaClearAnalysisResponse } from '@/lib/clinical/types';
import { buildWhatsappCaregiverReply } from '@/lib/whatsapp/caregiverFormatter';
import {
  createDefaultFamilyVault,
  decryptVaultPayload,
  encryptVaultPayload,
  isEncryptedEnvelope,
  mergeLongitudinalHistory,
  saveVisitToMember,
  validateMemberVisitMatch,
} from '../familyVault';

function makeMockResponse(opts: {
  date: string;
  age: number;
  sex: 'male' | 'female';
  hba1c: number;
  autoDetected?: boolean;
}): ShifaClearAnalysisResponse {
  const evaluation = evaluateClinicalDocument(
    {
      documentType: 'lab_report',
      reportDate: opts.date,
      facilityName: 'SEHA Abu Dhabi Clinic',
      biomarkers: [{ name: 'HbA1c', value: opts.hba1c, unit: '%' }],
      medications: [],
    },
    {
      age: opts.age,
      sex: opts.sex,
      unitSystem: 'SI',
      language: 'en',
      autoDetectedFromReport: opts.autoDetected,
    },
  );
  return {
    evaluation,
    narrative: {
      language: 'en',
      headline: `HbA1c ${opts.hba1c}% (${opts.date})`,
      overallSummary: 'Verified summary',
      biomarkerExplanations: {},
      medicationExplanations: {},
      alertTranslations: {},
      doctorQuestions: [],
      caregiverWhatsappSummary: 'Summary',
      spokenSummaryScript: 'Summary',
      source: 'verified_demo_cache',
    },
    aiPowered: false,
  };
}

describe('Track 2: Encrypted Multi-Member Family Vault & Longitudinal History', () => {
  it('encrypts and decrypts the Family Vault with AES-256-GCM and rejects an incorrect PIN', async () => {
    const vault = createDefaultFamilyVault();
    const envelope = await encryptVaultPayload(vault, '2026');
    expect(isEncryptedEnvelope(envelope)).toBe(true);
    expect(envelope.ciphertextB64.length).toBeGreaterThan(20);
    // Ciphertext must never contain plaintext member names
    expect(envelope.ciphertextB64).not.toContain('Mom');

    const unlocked = await decryptVaultPayload(envelope, '2026');
    expect(unlocked.members.length).toBe(vault.members.length);
    expect(unlocked.activeMemberId).toBe(vault.activeMemberId);

    await expect(decryptVaultPayload(envelope, '9999')).rejects.toThrow();
  });

  it('stitches multiple dated visits chronologically into historySI/historyUS with improving trend delta', () => {
    let vault = createDefaultFamilyVault();
    const v1 = makeMockResponse({ date: '2026-01-15', age: 71, sex: 'female', hba1c: 9.1 });
    const v2 = makeMockResponse({ date: '2026-06-15', age: 71, sex: 'female', hba1c: 8.2 });
    const v3 = makeMockResponse({ date: '2026-12-01', age: 71, sex: 'female', hba1c: 7.1 });

    const s1 = saveVisitToMember(vault, 'member-mom', v1);
    vault = s1.vault;
    const s2 = saveVisitToMember(vault, 'member-mom', v2);
    vault = s2.vault;
    const s3 = saveVisitToMember(vault, 'member-mom', v3);

    const hba1c = s3.enrichedResponse.evaluation.biomarkers.find((b) => b.canonicalId === 'hba1c');
    expect(hba1c?.historySI?.map((p) => p.value)).toEqual([9.1, 8.2, 7.1]);
    expect(hba1c?.trendDirection).toBe('improving');
    expect(hba1c?.trendDeltaText).toContain('-1.1');

    // Direct helper test
    const merged = mergeLongitudinalHistory(v3, s2.vault.members.find((m) => m.id === 'member-mom')!.visits);
    expect(merged.evaluation.biomarkers[0].historySI?.length).toBe(3);
  });

  it('enforces JCI IPSG.1 guard blocking mismatched auto-detected sex or age (>5y delta) into wrong member vault', () => {
    const vault = createDefaultFamilyVault();
    const mom = vault.members.find((m) => m.id === 'member-mom')!;

    const childReport = makeMockResponse({
      date: '2026-12-01',
      age: 5,
      sex: 'female',
      hba1c: 5.2,
      autoDetected: true,
    });
    const ageMismatch = validateMemberVisitMatch(mom, childReport);
    expect(ageMismatch.ok).toBe(false);

    const dadReport = makeMockResponse({
      date: '2026-12-01',
      age: 70,
      sex: 'male',
      hba1c: 7.4,
      autoDetected: true,
    });
    const sexMismatch = validateMemberVisitMatch(mom, dadReport);
    expect(sexMismatch.ok).toBe(false);

    const blocked = saveVisitToMember(vault, 'member-mom', dadReport);
    expect(blocked.blockedReason).toMatch(/IPSG\.1/);
    expect(blocked.vault.members.find((m) => m.id === 'member-mom')?.visits.length).toBe(0);
  });
});

describe('Track 2: WhatsApp Caregiver Bot Deterministic Formatter', () => {
  it('scrubs UAE Emirates IDs and formats urgent 998 panic labs + Euthyrox/Caltrate split cleanly', () => {
    const reply = buildWhatsappCaregiverReply(
      'Patient Name: Fatima Al-Suwaidi, Emirates ID: 784-1955-7654321-2. Potassium 6.3 mmol/L, Creatinine 228 umol/L. Medications: Euthyrox 50mcg OD, Caltrate 600mg OD, Glucophage 1000mg BD.',
      { age: 71, sex: 'female' },
    );

    expect(reply.overallRisk).toBe('urgent');
    expect(reply.piiRedactedCount).toBeGreaterThanOrEqual(2);
    expect(reply.replyText).not.toContain('784-1955-7654321-2');
    expect(reply.replyText).not.toContain('Fatima Al-Suwaidi');
    expect(reply.replyText).toContain('998');
    expect(reply.replyText).toContain('Potassium');
    expect(reply.replyText).toContain('Euthyrox');
    expect(reply.replyText).toContain('https://shifa-clear.vercel.app');
  });

  it('returns helpful caregiver onboarding prompt when message has no labs or meds', () => {
    const reply = buildWhatsappCaregiverReply('Hello ShifaClear!');
    expect(reply.overallRisk).toBe('routine');
    expect(reply.replyText).toContain('ShifaClear UAE Caregiver Check');
  });
});
