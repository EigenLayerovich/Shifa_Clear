import { NextRequest, NextResponse } from 'next/server';
import type { BiologicalSex, SupportedLanguage } from '@/lib/clinical/types';
import { isValidLanguage } from '@/lib/clinical/validation';
import { checkRateLimitDistributed, rateLimitHeaders } from '@/lib/security/rateLimit';
import { buildWhatsappCaregiverReply } from '@/lib/whatsapp/caregiverFormatter';

/**
 * Meta WhatsApp Cloud API Webhook Verification (GET)
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token');
  const challenge = req.nextUrl.searchParams.get('hub.challenge');
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === 'subscribe' && expectedToken && token === expectedToken && challenge) {
    return new NextResponse(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }
  return NextResponse.json(
    {
      service: 'ShifaClear WhatsApp Caregiver Webhook',
      status: 'ready',
      docs: 'POST { text, age?, sex?, language? } or Meta WhatsApp Cloud webhook payload.',
    },
    { status: 200 },
  );
}

/**
 * Incoming WhatsApp Caregiver Message Processor (POST)
 * Supports both Meta WhatsApp Cloud API webhook envelopes and direct caregiver JSON payloads.
 */
export async function POST(req: NextRequest) {
  const rate = await checkRateLimitDistributed(req, 'whatsapp', 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many WhatsApp webhook requests.' },
      { status: 429, headers: rateLimitHeaders(rate) },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body.' }, { status: 400 });
  }

  let incomingText = typeof body.text === 'string' ? body.text : '';
  let senderPhone: string | undefined = typeof body.from === 'string' ? body.from : undefined;

  if (!incomingText && Array.isArray(body.entry)) {
    const firstEntry = body.entry[0] as {
      changes?: Array<{
        value?: {
          messages?: Array<{ from?: string; text?: { body?: string } }>;
        };
      }>;
    };
    const msg = firstEntry?.changes?.[0]?.value?.messages?.[0];
    if (msg?.text?.body) {
      incomingText = msg.text.body;
      senderPhone = msg.from;
    }
  }

  if (!incomingText.trim()) {
    return NextResponse.json({ ok: true, ignored: true, reason: 'No text message in payload.' });
  }

  const age = typeof body.age === 'number' && Number.isFinite(body.age) ? body.age : undefined;
  const sex: BiologicalSex | undefined =
    body.sex === 'female' ? 'female' : body.sex === 'male' ? 'male' : undefined;
  const language: SupportedLanguage | undefined = isValidLanguage(body.language)
    ? body.language
    : undefined;

  const result = buildWhatsappCaregiverReply(incomingText, { age, sex, language });

  const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  let dispatchedViaMeta = false;

  if (waToken && waPhoneId && senderPhone) {
    try {
      const metaRes = await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: senderPhone,
          type: 'text',
          text: { body: result.replyText },
        }),
      });
      dispatchedViaMeta = metaRes.ok;
    } catch {
      dispatchedViaMeta = false;
    }
  }

  return NextResponse.json({
    ok: true,
    dispatchedViaMeta,
    ...result,
  });
}
