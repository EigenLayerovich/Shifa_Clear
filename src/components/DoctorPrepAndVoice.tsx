'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  FileDown,
  Languages,
  MessageCircle,
  ShieldCheck,
  Square,
  Stethoscope,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  PatientNarrative,
  SupportedLanguage,
  UnitSystem,
  VerifiedClinicalEvaluation,
} from '@/lib/clinical/types';
import { LANGUAGE_MAP, UI_STRINGS } from '@/lib/i18n/uiStrings';

interface DoctorPrepAndVoiceProps {
  evaluation: VerifiedClinicalEvaluation;
  narrative: PatientNarrative;
  language: SupportedLanguage;
  unitSystem: UnitSystem;
  isSpeaking: boolean;
  isLoadingAudio: boolean;
  audioProgress: number;
  audioProviderLabel: string | null;
  onToggleSpeak: () => void;
  onPrintDoctorBrief?: () => void;
}

export function DoctorPrepAndVoice({
  evaluation,
  narrative,
  language,
  unitSystem,
  isSpeaking,
  isLoadingAudio,
  audioProgress,
  audioProviderLabel,
  onToggleSpeak,
  onPrintDoctorBrief,
}: DoctorPrepAndVoiceProps) {
  const t = UI_STRINGS[language];
  const langMeta = LANGUAGE_MAP[language];
  const [checkedQuestions, setCheckedQuestions] = useState<Record<number, boolean>>({});
  const [showDoctorCard, setShowDoctorCard] = useState(false);
  const [copied, setCopied] = useState(false);

  const flaggedBiomarkers = useMemo(
    () => evaluation.biomarkers.filter((b) => b.status !== 'normal' && b.status !== 'unknown'),
    [evaluation.biomarkers],
  );

  const spokenSentences = useMemo(() => {
    const raw = (narrative.spokenSummaryScript || '').trim();
    if (!raw) return [];
    const parts = raw
      .split(/(?<=[.!?؟۔])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : [raw];
  }, [narrative.spokenSummaryScript]);

  const activeSentenceIdx = useMemo(() => {
    if (!isSpeaking || spokenSentences.length === 0) return -1;
    const totalChars = spokenSentences.reduce((sum, s) => sum + s.length, 0) || 1;
    const targetChar = Math.min(0.999, Math.max(0, audioProgress)) * totalChars;
    let acc = 0;
    for (let i = 0; i < spokenSentences.length; i++) {
      acc += spokenSentences[i].length;
      if (targetChar <= acc) return i;
    }
    return spokenSentences.length - 1;
  }, [isSpeaking, spokenSentences, audioProgress]);

  const handleCopyWhatsapp = async () => {
    try {
      await navigator.clipboard.writeText(narrative.caregiverWhatsappSummary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    } catch {
      // Fallback copy if clipboard restricted
      setCopied(false);
    }
  };

  return (
    <section
      aria-labelledby="doctor-prep-heading"
      className="print-break-avoid grid gap-5 lg:grid-cols-12"
    >
      {/* Doctor Visit Prep Checklist */}
      <div className="editorial-sheet rounded-2xl p-6 lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F2F7F5] text-[#0D5C56]">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="doctor-prep-heading" className="font-editorial text-2xl font-medium text-[#18181B]">
                {t.doctorPrepHeading}
              </h2>
              <p className="text-xs text-[#57534E]">{t.doctorPrepSub}</p>
            </div>
          </div>

          {/* 1-Click "Show My Doctor" Bilingual Handoff Toggle */}
          <button
            type="button"
            aria-pressed={showDoctorCard}
            onClick={() => setShowDoctorCard((prev) => !prev)}
            className={`no-print inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold shadow-xs transition ${
              showDoctorCard
                ? 'bg-slate-900 text-white hover:bg-slate-800'
                : 'border border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100'
            }`}
          >
            <Languages className="h-4 w-4" aria-hidden="true" />
            <span>
              {showDoctorCard
                ? 'Hide Clinician English Card'
                : 'Show My Doctor (English)'}
            </span>
          </button>
        </div>

        {/* Interactive Bilingual "Show My Doctor" Clinician Card (Always Clinical English LTR) */}
        {showDoctorCard && (
          <div
            dir="ltr"
            lang="en"
            className="clinical-card-enter mt-4 space-y-3 rounded-2xl border-2 border-slate-900 bg-slate-950 p-4 text-white shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-teal-300">
                  Clinician-Facing Handoff Card (English) • Patient Reading in {langMeta.nativeLabel}
                </p>
                <p className="mt-0.5 text-sm font-extrabold">
                  {evaluation.patientContext.sex === 'female' ? 'Female' : 'Male'},{' '}
                  {evaluation.patientContext.ageLabel || `${evaluation.patientContext.age}y`} •{' '}
                  {evaluation.facilityName || 'Outpatient Review'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300 ring-1 ring-emerald-400/30">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Rule Engine Verified
              </span>
            </div>

            {evaluation.alerts.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                  Active Deterministic Safety Alerts ({evaluation.alerts.length})
                </p>
                <ul className="space-y-1 text-xs">
                  {evaluation.alerts.map((a) => (
                    <li key={a.id} className="rounded-lg bg-rose-950/70 px-2.5 py-1.5 text-rose-100 ring-1 ring-rose-500/30">
                      <strong className="text-rose-300">[{a.severity.toUpperCase()} • {a.ruleId}]</strong>{' '}
                      {a.title}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {flaggedBiomarkers.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  Out-of-Range Labs ({flaggedBiomarkers.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {flaggedBiomarkers.slice(0, 8).map((b) => (
                    <span
                      key={b.id}
                      className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-100 ring-1 ring-white/15"
                    >
                      {b.displayName.split(' (')[0]}:{' '}
                      <strong className="text-amber-200 tabular-nums">
                        {unitSystem === 'SI' ? `${b.siValue} ${b.siUnit}` : `${b.usValue} ${b.usUnit}`}
                      </strong>{' '}
                      ({b.status.replace('_', ' ')})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {evaluation.medications.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                  Active Medications (UAE Brand → Generic)
                </p>
                <p className="text-xs leading-relaxed text-slate-200">
                  {evaluation.medications
                    .map((m) => `${m.brandName} (${m.genericName} ${m.dose})`)
                    .join(' • ')}
                </p>
              </div>
            )}
          </div>
        )}

        <ul className="mt-4 space-y-2.5">
          {narrative.doctorQuestions.map((question, idx) => {
            const isChecked = Boolean(checkedQuestions[idx]);
            return (
              <li key={idx}>
                <button
                  type="button"
                  aria-pressed={isChecked}
                  onClick={() =>
                    setCheckedQuestions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }
                  className={`flex min-h-[48px] w-full items-start gap-3 rounded-2xl border p-3.5 text-start text-sm font-semibold transition ${
                    isChecked
                      ? 'border-teal-300 bg-teal-50/70 text-teal-950'
                      : 'border-slate-200 bg-slate-50/50 text-slate-800 hover:border-teal-300 hover:bg-white'
                  }`}
                >
                  {isChecked ? (
                    <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
                  ) : (
                    <Square className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                  )}
                  <span className="leading-relaxed">{question}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Voice Read-Aloud & Caregiver Handoff Card */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCE5E2] bg-[#F5F8F7] p-6 lg:col-span-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-editorial text-xl font-medium text-[#18181B]">
              Voice &amp; Family Caregiver Card
            </h3>
            {audioProviderLabel && (
              <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[10px] font-extrabold text-teal-900">
                {audioProviderLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={isLoadingAudio}
            onClick={onToggleSpeak}
            className={`no-print flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-sm font-extrabold shadow-sm transition disabled:opacity-60 ${
              isSpeaking
                ? 'bg-rose-700 text-white hover:bg-rose-800'
                : 'bg-teal-700 text-white hover:bg-teal-800'
            }`}
          >
            {isSpeaking ? (
              <>
                <VolumeX className="h-5 w-5" aria-hidden="true" />
                <span>{t.stopAudioBtn}</span>
                <span className="ms-1 inline-flex h-4 items-end gap-0.5" aria-hidden="true">
                  {[0, 1, 2, 3].map((bar) => (
                    <span
                      key={bar}
                      style={{ '--bar-index': bar } as React.CSSProperties}
                      className="voice-eq-bar h-full w-1 rounded-full bg-white/90"
                    />
                  ))}
                </span>
              </>
            ) : (
              <>
                <Volume2 className="h-5 w-5" aria-hidden="true" />
                <span>{isLoadingAudio ? t.generatingAudioBtn : t.listenBtn}</span>
              </>
            )}
          </button>

          {/* Synced Teleprompter / Karaoke Sentence Highlight during TTS Playback */}
          {isSpeaking && spokenSentences.length > 0 && (
            <div
              aria-live="polite"
              className="rounded-2xl border-2 border-teal-300 bg-white p-3.5 shadow-xs space-y-1.5"
            >
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-teal-800">
                <span>Live Voice Teleprompter</span>
                <span className="tabular-nums">
                  {Math.min(spokenSentences.length, activeSentenceIdx + 1)} / {spokenSentences.length}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-500 sm:text-sm">
                {spokenSentences.map((sentence, idx) => {
                  const isActive = idx === activeSentenceIdx;
                  const isPast = idx < activeSentenceIdx;
                  return (
                    <span
                      key={idx}
                      className={`inline rounded-md px-1 py-0.5 transition-colors duration-300 ${
                        isActive
                          ? 'bg-teal-100 font-extrabold text-teal-950 ring-1 ring-teal-300'
                          : isPast
                            ? 'text-slate-600'
                            : 'text-slate-400'
                      }`}
                    >
                      {sentence}{' '}
                    </span>
                  );
                })}
              </p>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed whitespace-pre-line text-slate-700">
            {narrative.caregiverWhatsappSummary}
          </div>
        </div>

        <div className="no-print flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleCopyWhatsapp}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-teal-300 bg-white px-4 text-xs font-extrabold text-teal-900 shadow-xs transition hover:bg-teal-50"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>{t.copiedWhatsappBtn}</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>{t.copyWhatsappBtn}</span>
              </>
            )}
          </button>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(narrative.caregiverWhatsappSummary)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-800"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Send via WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={() => (onPrintDoctorBrief ? onPrintDoctorBrief() : window.print())}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-slate-800"
          >
            <FileDown className="h-4 w-4 text-teal-300" aria-hidden="true" />
            <span>Generate Doctor Brief (PDF)</span>
          </button>
        </div>
      </div>
    </section>
  );
}
