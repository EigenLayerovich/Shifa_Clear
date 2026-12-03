'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Clock,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import type { BiologicalSex } from '@/lib/clinical/types';
import type {
  FamilyRelation,
  FamilyVaultMember,
  FamilyVaultState,
  SavedVisitRecord,
} from '@/lib/vault/familyVault';

interface FamilyVaultPanelProps {
  vault: FamilyVaultState;
  isLocked: boolean;
  isEncrypted: boolean;
  pinError: string | null;
  vaultNotice: string | null;
  onUnlockVault: (pin: string) => void;
  onSetVaultPin: (pin: string) => void;
  onLockVault: () => void;
  onSelectMember: (member: FamilyVaultMember) => void;
  onAddMember: (input: { name: string; relation: FamilyRelation; age: number; sex: BiologicalSex }) => void;
  onOpenVisit: (member: FamilyVaultMember, visit: SavedVisitRecord) => void;
  onClearAllVault: () => void;
}

export function FamilyVaultPanel({
  vault,
  isLocked,
  isEncrypted,
  pinError,
  vaultNotice,
  onUnlockVault,
  onSetVaultPin,
  onLockVault,
  onSelectMember,
  onAddMember,
  onOpenVisit,
  onClearAllVault,
}: FamilyVaultPanelProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [showPinForm, setShowPinForm] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [unlockPin, setUnlockPin] = useState('');

  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState<FamilyRelation>('parent');
  const [newAge, setNewAge] = useState(68);
  const [newSex, setNewSex] = useState<BiologicalSex>('male');

  const activeMember =
    vault.members.find((m) => m.id === vault.activeMemberId) ?? vault.members[0];

  if (isLocked) {
    return (
      <section className="rounded-2xl border border-[#DCE5E2] bg-[#F2F7F5] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D5C56] text-white">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#18181B]">
                Encrypted Family Vault Locked (AES-256-GCM)
              </h2>
              <p className="text-xs text-[#57534E]">
                Enter your Family PIN to unlock saved visits and longitudinal trends on this device.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={12}
              value={unlockPin}
              onChange={(e) => setUnlockPin(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && unlockPin.trim().length >= 4) {
                  onUnlockVault(unlockPin.trim());
                  setUnlockPin('');
                }
              }}
              placeholder="Enter PIN"
              aria-label="Family Vault PIN"
              className="min-h-[38px] w-32 rounded-xl border border-[#C6DDD7] bg-white px-3 text-xs font-semibold text-[#18181B]"
            />
            <button
              type="button"
              disabled={unlockPin.trim().length < 4}
              onClick={() => {
                onUnlockVault(unlockPin.trim());
                setUnlockPin('');
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0D5C56] px-4 text-xs font-semibold text-white transition hover:bg-[#094742] disabled:opacity-50"
            >
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unlock</span>
            </button>
            <button
              type="button"
              onClick={onClearAllVault}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#DDD8CE] bg-white px-3 text-xs font-semibold text-[#57534E] hover:border-rose-300 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wipe Vault</span>
            </button>
          </div>
        </div>
        {pinError && (
          <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
            {pinError}
          </p>
        )}
      </section>
    );
  }

  return (
    <section
      aria-labelledby="family-vault-heading"
      className="rounded-2xl border border-[#E7E3DA] bg-white/95 p-5 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2F7F5] text-[#0D5C56]">
            <Users className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 id="family-vault-heading" className="text-sm font-bold text-[#18181B]">
              Family Health Vault &amp; Longitudinal History
            </h2>
            <p className="text-[11px] text-[#57534E]">
              Each scan saves to the selected family profile and stitches multi-visit lab trends automatically (JCI IPSG.1 protected).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DDD8CE] bg-[#FAF9F6] px-2.5 text-xs font-semibold text-[#18181B] hover:border-[#0D5C56] hover:text-[#0D5C56]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Member</span>
          </button>

          {isEncrypted ? (
            <button
              type="button"
              onClick={onLockVault}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#C6DDD7] bg-[#F2F7F5] px-2.5 text-xs font-semibold text-[#0D5C56] hover:bg-[#0D5C56] hover:text-white"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lock (AES-256)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowPinForm((v) => !v)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DDD8CE] bg-[#FAF9F6] px-2.5 text-xs font-semibold text-[#57534E] hover:border-[#0D5C56] hover:text-[#0D5C56]"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Set PIN Lock</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClearAllVault}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DDD8CE] bg-white px-2.5 text-xs font-semibold text-[#57534E] hover:border-rose-300 hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Vault</span>
          </button>
        </div>
      </div>

      {/* Member Selector Pills */}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {vault.members.map((member) => {
          const active = member.id === activeMember?.id;
          return (
            <button
              key={member.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectMember(member)}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition ${
                active
                  ? 'bg-[#0D5C56] text-white shadow-xs'
                  : 'border border-[#E7E3DA] bg-[#FAF9F6] text-[#18181B] hover:border-[#0D5C56]/60'
              }`}
            >
              <span>{member.name}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-[#EFECE5] text-[#57534E]'
                }`}
              >
                {member.visits.length} {member.visits.length === 1 ? 'visit' : 'visits'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Optional Add Family Member Inline Drawer */}
      {showAddForm && (
        <div className="mt-3 flex flex-wrap items-end gap-2.5 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] p-3 text-xs">
          <div className="min-w-[140px] flex-1">
            <label htmlFor="vault-member-name" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
              Member Name
            </label>
            <input
              id="vault-member-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Dad (68M)"
              className="min-h-[36px] w-full rounded-lg border border-[#DDD8CE] bg-white px-2.5 text-xs text-[#18181B]"
            />
          </div>
          <div>
            <label htmlFor="vault-member-age" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
              Age
            </label>
            <input
              id="vault-member-age"
              type="number"
              min={0}
              max={115}
              value={newAge}
              onChange={(e) => setNewAge(Math.max(0, Math.min(115, Number(e.target.value) || 0)))}
              className="min-h-[36px] w-16 rounded-lg border border-[#DDD8CE] bg-white px-2 text-xs font-semibold text-[#18181B]"
            />
          </div>
          <div>
            <label htmlFor="vault-member-sex" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
              Sex
            </label>
            <select
              id="vault-member-sex"
              value={newSex}
              onChange={(e) => setNewSex(e.target.value as BiologicalSex)}
              className="min-h-[36px] rounded-lg border border-[#DDD8CE] bg-white px-2 text-xs font-semibold text-[#18181B]"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
          <div>
            <label htmlFor="vault-member-rel" className="mb-1 block text-[11px] font-semibold text-[#57534E]">
              Relation
            </label>
            <select
              id="vault-member-rel"
              value={newRelation}
              onChange={(e) => setNewRelation(e.target.value as FamilyRelation)}
              className="min-h-[36px] rounded-lg border border-[#DDD8CE] bg-white px-2 text-xs font-semibold text-[#18181B]"
            >
              <option value="parent">Parent</option>
              <option value="spouse">Spouse</option>
              <option value="child">Child</option>
              <option value="other">Other</option>
            </select>
          </div>
          <button
            type="button"
            disabled={!newName.trim()}
            onClick={() => {
              onAddMember({ name: newName.trim(), relation: newRelation, age: newAge, sex: newSex });
              setNewName('');
              setShowAddForm(false);
            }}
            className="min-h-[36px] rounded-lg bg-[#0D5C56] px-4 text-xs font-semibold text-white hover:bg-[#094742] disabled:opacity-40"
          >
            Save Profile
          </button>
        </div>
      )}

      {/* Optional AES-256-GCM PIN Setup */}
      {showPinForm && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#C6DDD7] bg-[#F2F7F5] p-3 text-xs">
          <Lock className="h-4 w-4 shrink-0 text-[#0D5C56]" aria-hidden="true" />
          <span className="font-semibold text-[#18181B]">Encrypt this Family Vault with a 4–8 digit PIN (AES-256-GCM):</span>
          <input
            type="password"
            inputMode="numeric"
            maxLength={12}
            value={pinDraft}
            onChange={(e) => setPinDraft(e.target.value)}
            placeholder="4+ digits"
            className="min-h-[34px] w-28 rounded-lg border border-[#C6DDD7] bg-white px-2.5 text-xs font-semibold"
          />
          <button
            type="button"
            disabled={pinDraft.trim().length < 4}
            onClick={() => {
              onSetVaultPin(pinDraft.trim());
              setPinDraft('');
              setShowPinForm(false);
            }}
            className="min-h-[34px] rounded-lg bg-[#0D5C56] px-3.5 text-xs font-semibold text-white disabled:opacity-40"
          >
            Encrypt Vault
          </button>
        </div>
      )}

      {vaultNotice && (
        <p className="mt-2.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
          {vaultNotice}
        </p>
      )}

      {/* Active Member's Saved Visits */}
      {activeMember && activeMember.visits.length > 0 && (
        <div className="mt-3.5 border-t border-[#EFECE5] pt-3">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[#57534E]">
            <Clock className="h-3.5 w-3.5 text-[#0D5C56]" aria-hidden="true" />
            <span>
              Saved Timeline for {activeMember.name} ({activeMember.age}y, {activeMember.sex}) — click any visit to open:
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            {[...activeMember.visits].reverse().slice(0, 5).map((visit) => (
              <button
                key={visit.id}
                type="button"
                onClick={() => onOpenVisit(activeMember, visit)}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] px-3 py-1.5 text-start text-xs transition hover:border-[#0D5C56] hover:bg-[#F2F7F5]"
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    visit.overallRisk === 'urgent'
                      ? 'bg-rose-600'
                      : visit.overallRisk === 'attention'
                        ? 'bg-amber-500'
                        : 'bg-emerald-600'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-semibold text-[#18181B] tabular-nums">{visit.reportDate}</span>
                <span className="max-w-[180px] truncate text-[#57534E]">{visit.headline}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#0D5C56]" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
