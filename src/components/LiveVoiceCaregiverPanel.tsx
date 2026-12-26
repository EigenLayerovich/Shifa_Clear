'use client';

import React, { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import {
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import type { SupportedLanguage, VerifiedClinicalEvaluation } from '@/lib/clinical/types';
import { LANGUAGE_MAP } from '@/lib/i18n/uiStrings';

interface LiveVoiceCaregiverPanelProps {
  evaluation: VerifiedClinicalEvaluation;
  language: SupportedLanguage;
  sessionApiKey?: string;
}

interface VoiceTranscriptTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

function float32ToPcm16Base64(float32: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outputLen = Math.max(1, Math.floor(float32.length / ratio));
  const buffer = new ArrayBuffer(outputLen * 2);
  const view = new DataView(buffer);

  for (let i = 0; i < outputLen; i++) {
    const idx = Math.min(float32.length - 1, Math.floor(i * ratio));
    const sample = Math.max(-1, Math.min(1, float32[idx]));
    view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function pcm16Base64ToFloat32(b64: string): Float32Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

/**
 * Bidirectional Real-Time Caregiver Voice Companion powered by Gemini 3.8 Live API
 * (short-lived ephemeral auth token -> direct browser WebSocket audio streaming),
 * with automatic zero-failure fallback to grounded Push-to-Talk Voice Q&A.
 */
export function LiveVoiceCaregiverPanel({
  evaluation,
  language,
  sessionApiKey,
}: LiveVoiceCaregiverPanelProps) {
  const langMeta = LANGUAGE_MAP[language];
  const [mode, setMode] = useState<'idle' | 'connecting' | 'live_ws' | 'push_to_talk'>('idle');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isMicListening, setIsMicListening] = useState(false);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptTurn[]>([]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const liveSessionRef = useRef<any>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecRef = useRef<any>(null);

  const clearPlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputAudioCtxRef.current) {
      nextPlayTimeRef.current = outputAudioCtxRef.current.currentTime;
    }
  };

  const stopSession = () => {
    if (liveSessionRef.current) {
      try {
        liveSessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
        liveSessionRef.current.close();
      } catch {
        // ignore
      }
      liveSessionRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    clearPlaybackQueue();
    if (outputAudioCtxRef.current) {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsMicListening(false);
    setMode('idle');
  };

  useEffect(() => {
    return () => stopSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const appendTurn = (role: 'user' | 'assistant', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => [
      ...prev.slice(-7),
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, role, text: clean },
    ]);
  };

  const playPcm24kChunk = (b64: string) => {
    if (!outputAudioCtxRef.current) {
      outputAudioCtxRef.current = new AudioContext({ sampleRate: 24000 });
      nextPlayTimeRef.current = outputAudioCtxRef.current.currentTime;
    }
    const ctx = outputAudioCtxRef.current;
    const floatData = pcm16Base64ToFloat32(b64);
    const buffer = ctx.createBuffer(1, floatData.length, 24000);
    buffer.getChannelData(0).set(floatData);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(src);
    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((x) => x !== src);
    };
  };

  const startLiveVoiceSession = async () => {
    stopSession();
    setMode('connecting');
    setStatusNote(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionApiKey?.trim()) headers['x-gemini-api-key'] = sessionApiKey.trim();

      const res = await fetch('/api/live-token', {
        method: 'POST',
        headers,
        body: JSON.stringify({ evaluation, language }),
      });
      const data = await res.json();

      if (!res.ok || data.fallbackMode === 'push_to_talk' || !data.token) {
        setMode('push_to_talk');
        setStatusNote(
          data.reason ||
            'Grounded Push-to-Talk Voice mode active — tap the mic below to ask in your language.',
        );
        return;
      }

      // Request microphone stream before opening Live WebSocket
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      mediaStreamRef.current = stream;

      const ai = new GoogleGenAI({ apiKey: data.token, apiVersion: 'v1alpha' });
      const session = await ai.live.connect({
        model: data.model || 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setMode('live_ws');
            setIsMicListening(true);
            setStatusNote(
              `Connected to Gemini 3.8 Live (${langMeta.nativeLabel}) — speak naturally, interrupt anytime.`,
            );
          },
          onmessage: (msg: LiveServerMessage) => {
            const content = msg.serverContent;
            if (!content) return;
            if (content.interrupted) {
              clearPlaybackQueue();
            }
            if (content.modelTurn?.parts) {
              for (const part of content.modelTurn.parts) {
                if (part.inlineData?.data) {
                  playPcm24kChunk(part.inlineData.data);
                }
              }
            }
            if (content.inputTranscription?.text) {
              appendTurn('user', content.inputTranscription.text);
            }
            if (content.outputTranscription?.text) {
              appendTurn('assistant', content.outputTranscription.text);
            }
          },
          onerror: () => {
            setMode('push_to_talk');
            setIsMicListening(false);
            setStatusNote('Live WebSocket interrupted — switched cleanly to grounded Push-to-Talk Voice mode.');
          },
          onclose: () => {
            setIsMicListening(false);
          },
        },
      });

      liveSessionRef.current = session;

      const audioCtx = new AudioContext();
      inputAudioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (ev) => {
        if (!liveSessionRef.current) return;
        const inputData = ev.inputBuffer.getChannelData(0);
        const b64 = float32ToPcm16Base64(inputData, audioCtx.sampleRate);
        try {
          liveSessionRef.current.sendRealtimeInput({
            audio: { data: b64, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          // ignore closed socket frames
        }
      };
      source.connect(processor);
      processor.connect(audioCtx.destination);
    } catch (err) {
      setMode('push_to_talk');
      setStatusNote(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access or use grounded Push-to-Talk below.'
          : 'Live audio WebSocket unavailable on this network — grounded Push-to-Talk Voice mode ready.',
      );
    }
  };

  const handlePushToTalkTurn = () => {
    if (typeof window === 'undefined') return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatusNote('Browser speech recognition requires Chrome, Edge, or Safari.');
      return;
    }

    if (isMicListening && speechRecRef.current) {
      speechRecRef.current.stop();
      setIsMicListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = langMeta.speechLocale;
    rec.interimResults = false;
    rec.continuous = false;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = async (ev: any) => {
      const spoken = ev.results?.[0]?.[0]?.transcript?.trim();
      setIsMicListening(false);
      if (!spoken) return;
      appendTurn('user', spoken);
      setStatusNote('Checking locked clinical facts...');
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (sessionApiKey?.trim()) headers['x-gemini-api-key'] = sessionApiKey.trim();
        const qaRes = await fetch('/api/qa', {
          method: 'POST',
          headers,
          body: JSON.stringify({ question: spoken, evaluation, language }),
        });
        const qaData = await qaRes.json();
        const reply = qaData.answer || 'Please review these verified values with your doctor.';
        appendTurn('assistant', reply);
        setStatusNote(`Answered (${langMeta.nativeLabel}) · Grounded in verified report`);

        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(reply);
          u.lang = langMeta.speechLocale;
          window.speechSynthesis.speak(u);
        }
      } catch {
        setStatusNote('Could not fetch voice answer right now.');
      }
    };
    rec.onerror = () => {
      setIsMicListening(false);
      setStatusNote('Could not capture voice — check microphone permission.');
    };
    rec.onend = () => setIsMicListening(false);

    speechRecRef.current = rec;
    setIsMicListening(true);
    setStatusNote(`Listening in ${langMeta.nativeLabel}... speak your question now.`);
    rec.start();
  };

  return (
    <section
      aria-labelledby="live-voice-heading"
      className="no-print overflow-hidden rounded-2xl border border-[#C6DDD7] bg-[#F2F7F5]/75 p-5 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs ${
              mode === 'live_ws' ? 'bg-rose-700' : 'bg-[#0D5C56]'
            }`}
          >
            {mode === 'live_ws' ? (
              <Radio className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Headphones className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="live-voice-heading" className="text-sm font-bold text-[#18181B] sm:text-base">
                Live Voice Caregiver ({langMeta.nativeLabel})
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#0D5C56] ring-1 ring-[#C6DDD7]">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Gemini 3.8 Live · Fact-Locked
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Hands-free spoken dialogue for elderly parents — ask about labs, Ramadan timing, or 998 warnings in {langMeta.nativeLabel}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'idle' && (
            <button
              type="button"
              onClick={startLiveVoiceSession}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0D5C56] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#094742]"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>Start Live Voice Call</span>
            </button>
          )}

          {mode === 'connecting' && (
            <button
              type="button"
              disabled
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0D5C56] px-4 text-xs font-bold text-white opacity-80"
            >
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Connecting Live Audio...</span>
            </button>
          )}

          {mode === 'push_to_talk' && (
            <>
              <button
                type="button"
                onClick={handlePushToTalkTurn}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold text-white shadow-xs transition ${
                  isMicListening ? 'bg-rose-700 hover:bg-rose-800' : 'bg-[#0D5C56] hover:bg-[#094742]'
                }`}
              >
                {isMicListening ? (
                  <>
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                    <span>Listening... Tap to Stop</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>Tap to Speak ({langMeta.nativeLabel})</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={stopSession}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DDD8CE] bg-white px-3 text-xs font-semibold text-[#57534E] hover:text-rose-700"
              >
                <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </>
          )}

          {mode === 'live_ws' && (
            <button
              type="button"
              onClick={stopSession}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-rose-700 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-rose-800"
            >
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              <span>End Live Voice Call</span>
            </button>
          )}
        </div>
      </div>

      {statusNote && (
        <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0D5C56] ring-1 ring-[#DCE5E2]">
          <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{statusNote}</span>
        </p>
      )}

      {transcripts.length > 0 && (
        <div className="mt-3 space-y-2 rounded-xl border border-[#DCE5E2] bg-white p-3.5 text-xs">
          {transcripts.map((t) => (
            <div
              key={t.id}
              className={`rounded-lg px-3 py-2 ${
                t.role === 'user'
                  ? 'bg-[#FAF9F6] text-[#57534E]'
                  : 'bg-[#F2F7F5] font-medium text-[#18181B]'
              }`}
            >
              <span className="font-bold text-[#0D5C56]">
                {t.role === 'user' ? 'You: ' : 'ShifaClear: '}
              </span>
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
