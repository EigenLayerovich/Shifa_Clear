import { getAiResidencyInfo } from '@/lib/ai/gemini';

export interface ComplianceAuditEvent {
  event: 'shifaclear_api_audit';
  timestampISO: string;
  requestId: string;
  route: string;
  residencyMode: string;
  region: string;
  statusCode: number;
  latencyMs: number;
  rateLimitBackend: 'redis' | 'memory';
  overallRisk?: 'routine' | 'attention' | 'urgent';
  alertRuleIds?: string[];
  biomarkerCount?: number;
  medicationCount?: number;
}

/**
 * Zero-PHI Structured Compliance Audit Logger (UAE PDPL / Abu Dhabi ADHICS ready).
 * Strictly accepts ONLY operational telemetry and clinical rule IDs — NEVER logs patient names,
 * Emirates IDs, MRNs, raw text, images, or numeric lab values.
 */
export function buildComplianceAuditRecord(params: {
  route: string;
  statusCode: number;
  startedAtMs: number;
  rateLimitBackend: 'redis' | 'memory';
  overallRisk?: 'routine' | 'attention' | 'urgent';
  alertRuleIds?: string[];
  biomarkerCount?: number;
  medicationCount?: number;
}): ComplianceAuditEvent {
  const residency = getAiResidencyInfo();
  const requestId =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    event: 'shifaclear_api_audit',
    timestampISO: new Date().toISOString(),
    requestId,
    route: params.route,
    residencyMode: residency.mode,
    region: residency.region,
    statusCode: params.statusCode,
    latencyMs: Math.max(0, Date.now() - params.startedAtMs),
    rateLimitBackend: params.rateLimitBackend,
    overallRisk: params.overallRisk,
    alertRuleIds: params.alertRuleIds?.slice(0, 12),
    biomarkerCount: params.biomarkerCount,
    medicationCount: params.medicationCount,
  };
}

export function emitComplianceAuditLog(params: Parameters<typeof buildComplianceAuditRecord>[0]): void {
  if (process.env.VITEST) return;
  const record = buildComplianceAuditRecord(params);
  console.info(JSON.stringify(record));
}
