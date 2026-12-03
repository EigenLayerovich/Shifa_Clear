import type { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAiResidencyInfo, resolveApiKey } from '@/lib/ai/gemini';
import { buildComplianceAuditRecord } from '../auditLog';
import {
  __resetInMemoryRateLimitsForTest,
  checkRateLimitDistributed,
  rateLimitHeaders,
} from '../rateLimit';

function makeMockRequest(ip = '203.0.113.42'): NextRequest {
  return {
    headers: new Headers({ 'x-forwarded-for': ip }),
  } as unknown as NextRequest;
}

describe('Track 3: Distributed Redis Rate Limiting & Fallback', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    __resetInMemoryRateLimitsForTest();
  });

  it('uses Upstash Redis REST pipeline when configured and enforces HTTP 429 limits across instances', async () => {
    process.env.FORCE_RATE_LIMIT_TEST = '1';
    process.env.UPSTASH_REDIS_REST_URL = 'https://uae-redis.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'secret-token';

    let counter = 0;
    const mockFetch = vi.fn(async () => {
      counter++;
      return new Response(
        JSON.stringify([{ result: counter }, { result: 1 }, { result: 42_000 }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const req = makeMockRequest('198.51.100.7');
    const r1 = await checkRateLimitDistributed(req, 'analyze', 2, 60_000, mockFetch);
    const r2 = await checkRateLimitDistributed(req, 'analyze', 2, 60_000, mockFetch);
    const r3 = await checkRateLimitDistributed(req, 'analyze', 2, 60_000, mockFetch);

    expect(r1).toMatchObject({ allowed: true, remaining: 1, backend: 'redis' });
    expect(r2).toMatchObject({ allowed: true, remaining: 0, backend: 'redis' });
    expect(r3).toMatchObject({ allowed: false, remaining: 0, backend: 'redis' });
    expect(r3.retryAfterSec).toBe(42);

    const headers = rateLimitHeaders(r3);
    expect(headers['Retry-After']).toBe('42');
    expect(headers['X-RateLimit-Backend']).toBe('redis');
    expect(headers['X-RateLimit-Limit']).toBe('2');
  });

  it('gracefully fails over to bounded in-memory rate limiting when Redis is unreachable', async () => {
    process.env.FORCE_RATE_LIMIT_TEST = '1';
    process.env.UPSTASH_REDIS_REST_URL = 'https://unreachable.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'secret-token';

    const failingFetch = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;

    const req = makeMockRequest('198.51.100.88');
    const r1 = await checkRateLimitDistributed(req, 'qa', 1, 60_000, failingFetch);
    const r2 = await checkRateLimitDistributed(req, 'qa', 1, 60_000, failingFetch);

    expect(r1).toMatchObject({ allowed: true, backend: 'memory', remaining: 0 });
    expect(r2).toMatchObject({ allowed: false, backend: 'memory', remaining: 0 });
  });
});

describe('Track 3: Regional Vertex AI Residency & Zero-PHI Compliance Audit Log', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('activates GCC Vertex AI regional residency (me-central1) when env flags are set', () => {
    process.env.GOOGLE_GENAI_USE_VERTEXAI = 'true';
    process.env.GOOGLE_CLOUD_PROJECT = 'ku-shifaclear-uae';
    delete process.env.GOOGLE_CLOUD_LOCATION;
    delete process.env.GEMINI_API_KEY;

    const info = getAiResidencyInfo();
    expect(info.mode).toBe('vertex_ai_regional');
    expect(info.region).toBe('me-central1');
    expect(info.zeroDataRetentionReady).toBe(true);
    expect(resolveApiKey()).toBe('__VERTEX_AI_ADC__');

    const record = buildComplianceAuditRecord({
      route: '/api/analyze',
      statusCode: 200,
      startedAtMs: Date.now() - 250,
      rateLimitBackend: 'redis',
      overallRisk: 'urgent',
      alertRuleIds: ['PANIC_POTASSIUM', 'CROSS_METFORMIN_EGFR'],
      biomarkerCount: 6,
      medicationCount: 2,
    });

    expect(record.event).toBe('shifaclear_api_audit');
    expect(record.residencyMode).toBe('vertex_ai_regional');
    expect(record.region).toBe('me-central1');
    expect(record.alertRuleIds).toEqual(['PANIC_POTASSIUM', 'CROSS_METFORMIN_EGFR']);
    expect(record.latencyMs).toBeGreaterThanOrEqual(0);
    expect(record.requestId.length).toBeGreaterThan(8);
  });

  it('defaults to google_ai_studio when Vertex AI env vars are not enabled', () => {
    delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
    delete process.env.GOOGLE_CLOUD_PROJECT;
    const info = getAiResidencyInfo();
    expect(info.mode).toBe('google_ai_studio');
    expect(info.region).toBe('global');
  });
});
