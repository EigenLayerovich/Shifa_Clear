import type { NextRequest } from 'next/server';

interface RateLimitBucket {
  timestamps: number[];
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSec: number;
  limit: number;
  remaining: number;
  backend: 'redis' | 'memory';
}

const buckets = new Map<string, RateLimitBucket>();

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'local-client';
}

function resolveRedisConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ''), token };
}

export function rateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(decision.limit),
    'X-RateLimit-Remaining': String(Math.max(0, decision.remaining)),
    'X-RateLimit-Backend': decision.backend,
  };
  if (!decision.allowed) {
    headers['Retry-After'] = String(Math.max(1, decision.retryAfterSec));
  }
  return headers;
}

/**
 * Synchronous per-instance sliding-window fallback rate limiter.
 * Uses bounded Map cleanup so memory stays strictly O(active clients).
 */
export function checkRateLimit(
  req: NextRequest,
  routeKey: string,
  maxRequests = 25,
  windowMs = 60_000,
): RateLimitDecision {
  if (process.env.VITEST && !process.env.FORCE_RATE_LIMIT_TEST) {
    return { allowed: true, retryAfterSec: 0, limit: maxRequests, remaining: maxRequests, backend: 'memory' };
  }

  const now = Date.now();
  const key = `${routeKey}:${getClientIp(req)}`;
  const cutoff = now - windowMs;

  const entry = buckets.get(key) || { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, entry);
    return { allowed: false, retryAfterSec, limit: maxRequests, remaining: 0, backend: 'memory' };
  }

  entry.timestamps.push(now);
  buckets.set(key, entry);

  if (buckets.size > 500) {
    for (const [k, b] of buckets.entries()) {
      const fresh = b.timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(k);
      else b.timestamps = fresh;
    }
  }

  return {
    allowed: true,
    retryAfterSec: 0,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
    backend: 'memory',
  };
}

/**
 * Distributed Upstash Redis / Vercel KV REST Rate Limiter with automatic fail-open fallback
 * to the per-instance sliding-window limiter if Redis is not configured or temporarily unreachable.
 * Keeps latency strictly bounded (1.5s timeout) so emergency clinical alerts are never blocked.
 */
export async function checkRateLimitDistributed(
  req: NextRequest,
  routeKey: string,
  maxRequests = 25,
  windowMs = 60_000,
  fetchImpl: typeof fetch = fetch,
): Promise<RateLimitDecision> {
  if (process.env.VITEST && !process.env.FORCE_RATE_LIMIT_TEST) {
    return { allowed: true, retryAfterSec: 0, limit: maxRequests, remaining: maxRequests, backend: 'memory' };
  }

  const redis = resolveRedisConfig();
  if (!redis) {
    return checkRateLimit(req, routeKey, maxRequests, windowMs);
  }

  const windowBucket = Math.floor(Date.now() / windowMs);
  const redisKey = `shifaclear:rl:${routeKey}:${getClientIp(req)}:${windowBucket}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);

  try {
    const res = await fetchImpl(`${redis.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['PEXPIRE', redisKey, String(windowMs + 5000), 'NX'],
        ['PTTL', redisKey],
      ]),
      signal: controller.signal,
    });

    if (!res.ok) {
      return checkRateLimit(req, routeKey, maxRequests, windowMs);
    }

    const payload = (await res.json()) as Array<{ result?: number }>;
    const count = Number(payload?.[0]?.result ?? 1);
    const pttl = Number(payload?.[2]?.result ?? windowMs);
    const retryAfterSec = Math.max(1, Math.ceil((pttl > 0 ? pttl : windowMs) / 1000));

    if (count > maxRequests) {
      return {
        allowed: false,
        retryAfterSec,
        limit: maxRequests,
        remaining: 0,
        backend: 'redis',
      };
    }

    return {
      allowed: true,
      retryAfterSec: 0,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - count),
      backend: 'redis',
    };
  } catch {
    return checkRateLimit(req, routeKey, maxRequests, windowMs);
  } finally {
    clearTimeout(timer);
  }
}

export function __resetInMemoryRateLimitsForTest() {
  buckets.clear();
}
