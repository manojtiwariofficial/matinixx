import { Check, Lock, Pencil, Plus, Shield, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../contexts/AppContext';
import type { Certification, ViewerProfile } from '../types/ott';
import { ALL_LANGUAGES, hashPinClient } from '../utilities/ottLogic';

const AVATAR_SWATCHES = ['#D8006C', '#10b981', '#38bdf8', '#f97316', '#e11d48', '#a855f7'];
const CERT_OPTIONS: Certification[] = ['U', 'U/A 7+', 'U/A 13+', 'U/A 16+', 'A'];

export function ProfileSelectionPage() {
  const { profiles, activeProfile, setActiveProfile } = useApp();
  const navigate = useNavigate();
  const [pinTarget, setPinTarget] = useState<ViewerProfile | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const handleSelect = (profile: ViewerProfile) => {
    if (profile.pinHash && profile.id !== activeProfile.id) {
      setPinTarget(profile);
      setPinInput('');
      setPinError('');
      return;
    }
    setActiveProfile(profile.id);
    navigate(profile.isKids ? '/kids' : '/');
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTarget) return;
    if (hashPinClient(pinInput) !== pinTarget.pinHash) {
      setPinError('Incorrect 4-digit PIN.');
      return;
    }
    setActiveProfile(pinTarget.id);
    setPinTarget(null);
    navigate(pinTarget.isKids ? '/kids' : '/');
  };

  return (
    <div className="min-h-screen bg-[#000000] flex flex-col items-center justify-center px-4 py-16">
      <div className="mb-10">
        <BrandLogo size="lg" />
      </div>

      <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mb-2 text-center">
        Who’s watching?
      </h1>
      <p className="text-sm text-zinc-400 mb-10 text-center">
        Each profile maintains its own Watchlist, Continue Watching, recommendations, and parental controls.
      </p>

      <div className="flex flex-wrap justify-center gap-6 sm:gap-8 max-w-4xl mb-10">
        {profiles.map((profile) => {
          const isCurrent = profile.id === activeProfile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => handleSelect(profile)}
              className="group flex flex-col items-center w-32 cursor-pointer"
            >
              <div
                className={`relative w-28 h-28 rounded-2xl flex items-center justify-center font-display text-3xl font-extrabold text-[#ECEEF0] transition-transform duration-200 group-hover:scale-105 ${
                  isCurrent ? 'ring-3 ring-[#D8006C] ring-offset-4 ring-offset-[#000000]' : ''
                }`}
                style={{ backgroundColor: profile.avatarColor }}
              >
                {profile.avatarInitials}
                {profile.pinHash && (
                  <span className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full bg-[#141417] border border-white/20 text-zinc-200 flex items-center justify-center">
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <span className="mt-3 font-display font-semibold text-base text-zinc-200 group-hover:text-white truncate w-full text-center">
                {profile.name}
              </span>
              <span className="text-xs text-zinc-500">
                {profile.isKids ? 'Kids Mode' : profile.maxCertification}
              </span>
            </button>
          );
        })}

        <Link
          to="/profiles/manage"
          className="group flex flex-col items-center w-32"
        >
          <div className="w-28 h-28 rounded-2xl bg-white/[0.06] border border-dashed border-white/25 group-hover:border-[#D8006C] group-hover:bg-white/10 flex items-center justify-center text-zinc-300 group-hover:text-[#FF3B9A] transition-colors">
            <Plus className="w-8 h-8" />
          </div>
          <span className="mt-3 font-display font-semibold text-base text-zinc-400 group-hover:text-white">
            Add Profile
          </span>
        </Link>
      </div>

      <Link
        to="/profiles/manage"
        className="px-6 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm font-semibold text-zinc-200 hover:bg-white/15 hover:text-white transition-colors"
      >
        Manage Profiles
      </Link>

      {pinTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleUnlock} className="w-full max-w-sm bg-[#141417] border border-white/15 rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-white mb-1">
              Unlock {pinTarget.name}
            </h2>
            <p className="text-xs text-zinc-400 mb-4">Enter this profile’s 4-digit PIN to continue.</p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              aria-label="Profile PIN"
              className="w-full px-4 py-3 rounded-xl bg-[#000000] border border-white/15 text-center text-xl tracking-[0.5em] text-white font-mono mb-3"
              autoFocus
            />
            {pinError && <p className="text-xs text-rose-400 mb-3">{pinError}</p>}
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm cursor-pointer"
              >
                Unlock Profile
              </button>
              <button
                type="button"
                onClick={() => setPinTarget(null)}
                className="px-4 py-2.5 rounded-xl bg-white/10 text-zinc-200 text-sm cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function ProfileManagementPage() {
  const { profiles, createProfile, updateProfile, deleteProfile } = useApp();
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [name, setName] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_SWATCHES[0]);
  const [isKids, setIsKids] = useState(false);
  const [maxCert, setMaxCert] = useState<Certification>('A');
  const [language, setLanguage] = useState('Hindi');
  const [pin, setPin] = useState('');
  const [autoplayNext, setAutoplayNext] = useState(true);
  const [formError, setFormError] = useState('');

  const openNew = () => {
    setEditingId('new');
    setName('');
    setAvatarColor(AVATAR_SWATCHES[2]);
    setIsKids(false);
    setMaxCert('U/A 16+');
    setLanguage('Hindi');
    setPin('');
    setAutoplayNext(true);
    setFormError('');
  };

  const openEdit = (p: ViewerProfile) => {
    setEditingId(p.id);
    setName(p.name);
    setAvatarColor(p.avatarColor);
    setIsKids(p.isKids);
    setMaxCert(p.maxCertification);
    setLanguage(p.preferredLanguage);
    setPin('');
    setAutoplayNext(p.autoplayNext);
    setFormError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Profile name is required.');
      return;
    }
    if (pin && !/^\d{4}$/.test(pin)) {
      setFormError('Profile PIN must be exactly 4 digits.');
      return;
    }

    const effectiveCert: Certification = isKids ? 'U/A 7+' : maxCert;
    const initials = name
      .trim()
      .split(/\s+/)
      .map((s) => s[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);

    if (editingId === 'new') {
      await createProfile({
        name: name.trim(),
        avatarColor,
        avatarInitials: initials || 'MX',
        isKids,
        isMain: false,
        maxCertification: effectiveCert,
        preferredLanguage: language,
        pinHash: pin ? hashPinClient(pin) : undefined,
        autoplayNext,
      });
    } else if (editingId) {
      const target = profiles.find((p) => p.id === editingId);
      if (target) {
        await updateProfile({
          ...target,
          name: name.trim(),
          avatarColor,
          avatarInitials: initials || target.avatarInitials,
          isKids: target.isMain ? false : isKids,
          maxCertification: target.isMain ? maxCert : effectiveCert,
          preferredLanguage: language,
          pinHash: pin ? hashPinClient(pin) : target.pinHash,
          autoplayNext,
        });
      }
    }
    setEditingId(null);
  };

  return (
    <div className="pt-24 pb-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Manage Profiles</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Create additional profiles, set Kids Mode limits, and configure 4-digit profile PIN protection.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/profiles"
            className="px-4 py-2.5 rounded-xl bg-white/10 text-sm font-medium text-white hover:bg-white/15"
          >
            Switch Profile
          </Link>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Profile
          </button>
        </div>
      </div>

      {/* Profiles List */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        {profiles.map((p) => (
          <div
            key={p.id}
            className="p-4 rounded-2xl bg-[#141417] border border-white/10 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-14 h-14 rounded-xl flex items-center justify-center font-display text-lg font-extrabold text-[#ECEEF0] shrink-0"
                style={{ backgroundColor: p.avatarColor }}
              >
                {p.avatarInitials}
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-white truncate">
                  {p.name} {p.isMain && <span className="text-xs font-normal text-[#FF3B9A]">· Main</span>}
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {p.isKids ? 'Kids Mode' : `Up to ${p.maxCertification}`} · {p.preferredLanguage}
                  {p.pinHash ? ' · PIN Locked' : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => openEdit(p)}
                aria-label={`Edit ${p.name}`}
                className="p-2 rounded-lg bg-white/10 text-zinc-200 hover:bg-white/20 cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
              {!p.isMain && (
                <button
                  type="button"
                  onClick={() => void deleteProfile(p.id)}
                  aria-label={`Delete ${p.name}`}
                  className="p-2 rounded-lg bg-white/10 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Profile Form */}
      {editingId && (
        <form onSubmit={handleSave} className="p-6 rounded-2xl bg-[#141417] border border-white/15 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">
              {editingId === 'new' ? 'Create New Profile' : 'Edit Profile'}
            </h2>
            <Shield className="w-5 h-5 text-[#FF3B9A]" />
          </div>

          {formError && (
            <p className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300" role="alert">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Profile Name
              </label>
              <input
                id="prof-name"
                type="text"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Family, Ananya, Kids"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="prof-lang" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Preferred Language
              </label>
              <select
                id="prof-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              >
                {ALL_LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-zinc-300 mb-2">Avatar Accent Color</p>
            <div className="flex items-center gap-2.5">
              {AVATAR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setAvatarColor(swatch)}
                  aria-label={`Select color ${swatch}`}
                  className="w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
                  style={{ backgroundColor: swatch }}
                >
                  {avatarColor === swatch && <Check className="w-4 h-4 text-[#ECEEF0]" />}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-cert" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Maximum Content Certification
              </label>
              <select
                id="prof-cert"
                value={isKids ? 'U/A 7+' : maxCert}
                disabled={isKids}
                onChange={(e) => setMaxCert(e.target.value as Certification)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white disabled:opacity-50"
              >
                {CERT_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-pin" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Optional 4-Digit Profile PIN
              </label>
              <input
                id="prof-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Leave blank to keep unchanged"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="inline-flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isKids}
                onChange={(e) => setIsKids(e.target.checked)}
                className="accent-[#D8006C] w-4 h-4"
              />
              Kids Profile (strictly U & U/A 7+ only)
            </label>

            <label className="inline-flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoplayNext}
                onChange={(e) => setAutoplayNext(e.target.checked)}
                className="accent-[#D8006C] w-4 h-4"
              />
              Auto-play next episode
            </label>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] cursor-pointer"
            >
              Save Profile
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="px-5 py-2.5 rounded-xl bg-white/10 text-zinc-200 text-sm hover:bg-white/15 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
