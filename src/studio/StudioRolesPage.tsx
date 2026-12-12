import { ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import type { UserRole } from '../../shared/contracts';
import {
  BOOTSTRAPPED_OWNER_EMAIL,
  BOOTSTRAPPED_OWNER_UID,
  isPlatformSuperAdminRole,
} from '../authentication/studioRoleService';
import { useApp } from '../contexts/AppContext';
import { studioService, type StudioStaffRoleRecord } from './studioService';

export function StudioRolesPage() {
  const { user, studioRole, pushToast } = useApp();
  const [roles, setRoles] = useState<StudioStaffRoleRecord[]>([]);
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<UserRole, 'viewer'>>('studio_editor');

  const isAdmin = isPlatformSuperAdminRole(studioRole);

  const loadRoles = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const data = await studioService.listCollection<StudioStaffRoleRecord>('studioRoles', 50);
      setRoles(data);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load Studio staff roles.', 'error');
    }
  }, [isAdmin, pushToast]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    if (!uid.trim() || !email.trim()) {
      pushToast('Firebase UID and verified email are required.', 'error');
      return;
    }
    try {
      const exists = roles.some((r) => r.uid === uid.trim());
      await studioService.saveStaffRole(user, { uid, email, role, active: true }, !exists);
      setUid('');
      setEmail('');
      await loadRoles();
      pushToast(`Assigned ${role} to ${email}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save staff role.', 'error');
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-8 rounded-2xl bg-[#141417] border border-white/10 text-center">
        <ShieldCheck className="w-8 h-8 text-[#FF3B9A] mx-auto mb-3" />
        <h1 className="font-display text-xl font-bold text-white">Studio Admin Privileges Required</h1>
        <p className="text-xs text-zinc-400 mt-1">Only Studio Administrators can manage `/studioRoles` assignments.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Studio Staff & RBAC</h1>
        <p className="text-xs sm:text-sm text-zinc-400 mt-1">
          Manage verified Studio Administrators, Editors, and Uploaders stored in Cloud Firestore (`/studioRoles/{'{uid}'}`).
        </p>
      </div>

      <div className="p-4 rounded-xl bg-[#141417] border border-[#D8006C]/75 text-xs text-zinc-300">
        Primary Bootstrapped Super Admin: <strong className="text-white">{BOOTSTRAPPED_OWNER_EMAIL}</strong>{' '}
        <span className="font-mono text-[11px] text-zinc-400">(UID: {BOOTSTRAPPED_OWNER_UID})</span> — exact verified UID + email pair enforced by Firestore Rules and backend auth middleware.
      </div>

      <form onSubmit={handleAssign} className="p-5 rounded-2xl bg-[#141417] border border-white/10 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label htmlFor="role-uid" className="block text-xs text-zinc-300 mb-1">Firebase User UID</label>
          <input
            id="role-uid"
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            placeholder="uid_abc123"
            className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
        </div>
        <div>
          <label htmlFor="role-email" className="block text-xs text-zinc-300 mb-1">Staff Email</label>
          <input
            id="role-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="editor@matinixx.com"
            className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
        </div>
        <div>
          <label htmlFor="role-level" className="block text-xs text-zinc-300 mb-1">Role</label>
          <select
            id="role-level"
            value={role}
            onChange={(e) => setRole(e.target.value as Exclude<UserRole, 'viewer'>)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          >
            <option value="studio_editor">Studio Editor</option>
            <option value="studio_uploader">Studio Uploader</option>
            <option value="studio_admin">Studio Admin</option>
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Assign Role
        </button>
      </form>

      <div className="space-y-2">
        {roles.map((r) => (
          <div key={r.uid} className="p-4 rounded-xl bg-[#141417] border border-white/10 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-white">{r.email}</p>
              <p className="text-[11px] text-zinc-400 font-mono">
                UID: {r.uid} · Role: <span className="text-[#FF3B9A]">{r.role}</span> · {r.active ? 'Active' : 'Suspended'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void studioService.deleteStaffRole(r.uid).then(() => loadRoles())}
              aria-label={`Revoke role for ${r.email}`}
              className="p-2 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
