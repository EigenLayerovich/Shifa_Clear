import type {
  BiologicalSex,
  DrugAllergyClass,
  EvaluatedBiomarker,
  ShifaClearAnalysisResponse,
} from '@/lib/clinical/types';

export type FamilyRelation = 'self' | 'parent' | 'child' | 'spouse' | 'other';

export interface SavedVisitRecord {
  id: string;
  savedAtISO: string;
  reportDate: string;
  facilityName?: string;
  overallRisk: 'routine' | 'attention' | 'urgent';
  headline: string;
  response: ShifaClearAnalysisResponse;
}

export interface FamilyVaultMember {
  id: string;
  name: string;
  relation: FamilyRelation;
  age: number;
  sex: BiologicalSex;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  allergies?: DrugAllergyClass[];
  visits: SavedVisitRecord[];
}

export interface FamilyVaultState {
  version: 1;
  activeMemberId: string;
  members: FamilyVaultMember[];
}

export interface EncryptedVaultEnvelope {
  version: 1;
  encrypted: true;
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
}

export const FAMILY_VAULT_STORAGE_KEY = 'shifaclear_family_vault_v1';

export function createDefaultFamilyVault(): FamilyVaultState {
  return {
    version: 1,
    activeMemberId: 'member-self',
    members: [
      {
        id: 'member-self',
        name: 'Self',
        relation: 'self',
        age: 35,
        sex: 'male',
        visits: [],
      },
      {
        id: 'member-mom',
        name: 'Mom (71F)',
        relation: 'parent',
        age: 71,
        sex: 'female',
        visits: [],
      },
      {
        id: 'member-child',
        name: 'Child (5F)',
        relation: 'child',
        age: 5,
        sex: 'female',
        visits: [],
      },
    ],
  };
}

/**
 * JCI IPSG.1 Vault Identity Guardrail:
 * Prevents saving an auto-detected report belonging to a different sex or markedly different age
 * (>5y delta) into the wrong family member's longitudinal chart.
 */
export function validateMemberVisitMatch(
  member: FamilyVaultMember,
  incoming: ShifaClearAnalysisResponse,
): { ok: true } | { ok: false; reason: string } {
  const ctx = incoming.evaluation.patientContext;
  if (!ctx.autoDetectedFromReport) return { ok: true };

  if (ctx.sex !== member.sex) {
    return {
      ok: false,
      reason: `JCI IPSG.1 Guard: Report demographics (${ctx.sex}, ${ctx.ageLabel || `${ctx.age}y`}) do not match ${member.name} (${member.sex}, ${member.age}y). Create or select the matching family profile first.`,
    };
  }
  if (Math.abs(ctx.age - member.age) > 5) {
    return {
      ok: false,
      reason: `JCI IPSG.1 Guard: Report age (${ctx.ageLabel || `${ctx.age}y`}) differs from ${member.name} (${member.age}y) by more than 5 years. Select the matching family member to prevent chart mixing.`,
    };
  }
  return { ok: true };
}

function isBiomarkerImproving(bio: EvaluatedBiomarker, prevSI: number): 'improving' | 'worsening' | 'stable' {
  const diff = bio.siValue - prevSI;
  const rel = Math.abs(diff) / Math.max(Math.abs(prevSI), 0.01);
  if (rel < 0.025) return 'stable';

  const low = bio.refLowSI;
  const high = bio.refHighSI;
  const distToRange = (v: number): number => {
    if (low !== undefined && v < low) return low - v;
    if (high !== undefined && v > high) return v - high;
    return 0;
  };
  const prevDist = distToRange(prevSI);
  const currDist = distToRange(bio.siValue);
  if (currDist < prevDist) return 'improving';
  if (currDist > prevDist) return 'worsening';
  return 'stable';
}

/**
 * Stitches a member's prior saved visits chronologically into the newly analyzed response
 * so LongitudinalTrendChart renders multi-visit trajectories automatically across months.
 */
export function mergeLongitudinalHistory(
  incoming: ShifaClearAnalysisResponse,
  priorVisits: SavedVisitRecord[],
): ShifaClearAnalysisResponse {
  if (priorVisits.length === 0) return incoming;

  const currentDate = incoming.evaluation.reportDate || new Date().toISOString().slice(0, 10);
  const mergedBiomarkers: EvaluatedBiomarker[] = incoming.evaluation.biomarkers.map((bio) => {
    const siByDate = new Map<string, number>();
    const usByDate = new Map<string, number>();

    // Collect existing points from prior saved visits for this exact canonicalId
    for (const visit of priorVisits) {
      const priorMatch = visit.response.evaluation.biomarkers.find(
        (b) => b.canonicalId === bio.canonicalId && b.status !== 'unknown',
      );
      if (!priorMatch) continue;
      if (priorMatch.historySI && priorMatch.historySI.length > 0) {
        for (const pt of priorMatch.historySI) siByDate.set(pt.date, pt.value);
      } else {
        siByDate.set(visit.reportDate, priorMatch.siValue);
      }
      if (priorMatch.historyUS && priorMatch.historyUS.length > 0) {
        for (const pt of priorMatch.historyUS) usByDate.set(pt.date, pt.value);
      } else {
        usByDate.set(visit.reportDate, priorMatch.usValue);
      }
    }

    // Preserve any multi-visit history already embedded inside the incoming report
    if (bio.historySI && bio.historySI.length > 0) {
      for (const pt of bio.historySI) siByDate.set(pt.date, pt.value);
    }
    if (bio.historyUS && bio.historyUS.length > 0) {
      for (const pt of bio.historyUS) usByDate.set(pt.date, pt.value);
    }

    // Add current visit reading
    siByDate.set(currentDate, bio.siValue);
    usByDate.set(currentDate, bio.usValue);

    const historySI = Array.from(siByDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, value }));
    const historyUS = Array.from(usByDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, value }));

    if (historySI.length < 2) return bio;

    const prevSI = historySI[historySI.length - 2].value;
    const prevUS = historyUS.length >= 2 ? historyUS[historyUS.length - 2].value : bio.priorUsValue;
    const deltaSI = Number((bio.siValue - prevSI).toFixed(2));
    const sign = deltaSI > 0 ? '+' : '';
    const trendDirection = isBiomarkerImproving(bio, prevSI);

    return {
      ...bio,
      historySI,
      historyUS,
      priorSiValue: prevSI,
      priorUsValue: prevUS,
      trendDirection,
      trendDeltaText: `${sign}${deltaSI} ${bio.siUnit} vs ${historySI[historySI.length - 2].date}`,
    };
  });

  return {
    ...incoming,
    evaluation: {
      ...incoming.evaluation,
      priorReportDate: priorVisits[priorVisits.length - 1]?.reportDate || incoming.evaluation.priorReportDate,
      biomarkers: mergedBiomarkers,
    },
  };
}

/**
 * Adds a visit into the active family member's timeline (deduplicating same-date identical headlines)
 * and keeps the newest 12 visits per family member.
 */
export function saveVisitToMember(
  vault: FamilyVaultState,
  memberId: string,
  response: ShifaClearAnalysisResponse,
): { vault: FamilyVaultState; enrichedResponse: ShifaClearAnalysisResponse; blockedReason?: string } {
  const member = vault.members.find((m) => m.id === memberId);
  if (!member) {
    return { vault, enrichedResponse: response };
  }

  const check = validateMemberVisitMatch(member, response);
  if (!check.ok) {
    return { vault, enrichedResponse: response, blockedReason: check.reason };
  }

  const enrichedResponse = mergeLongitudinalHistory(response, member.visits);
  const reportDate = enrichedResponse.evaluation.reportDate || new Date().toISOString().slice(0, 10);
  const newVisit: SavedVisitRecord = {
    id: `visit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    savedAtISO: new Date().toISOString(),
    reportDate,
    facilityName: enrichedResponse.evaluation.facilityName,
    overallRisk: enrichedResponse.evaluation.overallRisk,
    headline: enrichedResponse.narrative.headline,
    response: enrichedResponse,
  };

  const filteredPrior = member.visits.filter(
    (v) => !(v.reportDate === reportDate && v.headline === newVisit.headline),
  );
  const nextVisits = [...filteredPrior, newVisit].slice(-12);

  const nextVault: FamilyVaultState = {
    ...vault,
    activeMemberId: memberId,
    members: vault.members.map((m) => (m.id === memberId ? { ...m, visits: nextVisits } : m)),
  };
  return { vault: nextVault, enrichedResponse };
}

// =========================================================================
// Web Crypto API AES-256-GCM Client-Side Vault Encryption (PBKDF2-SHA256)
// =========================================================================

function toBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function deriveAesKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const saltBuf = new Uint8Array(salt.byteLength);
  saltBuf.set(salt);
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuf,
      iterations: 120_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptVaultPayload(
  vault: FamilyVaultState,
  pin: string,
): Promise<EncryptedVaultEnvelope> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(pin, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(vault));
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded,
  );
  return {
    version: 1,
    encrypted: true,
    saltB64: toBase64(salt),
    ivB64: toBase64(iv),
    ciphertextB64: toBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptVaultPayload(
  envelope: EncryptedVaultEnvelope,
  pin: string,
): Promise<FamilyVaultState> {
  const salt = fromBase64(envelope.saltB64);
  const iv = fromBase64(envelope.ivB64);
  const ivBuf = new Uint8Array(iv.byteLength);
  ivBuf.set(iv);
  const cipherBytes = fromBase64(envelope.ciphertextB64);
  const cipherBuf = new Uint8Array(cipherBytes.byteLength);
  cipherBuf.set(cipherBytes);
  const key = await deriveAesKey(pin, salt);
  const plainBuffer = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBuf },
    key,
    cipherBuf,
  );
  return JSON.parse(new TextDecoder().decode(plainBuffer)) as FamilyVaultState;
}

export function isEncryptedEnvelope(raw: unknown): raw is EncryptedVaultEnvelope {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      (raw as EncryptedVaultEnvelope).encrypted === true &&
      typeof (raw as EncryptedVaultEnvelope).ciphertextB64 === 'string',
  );
}
