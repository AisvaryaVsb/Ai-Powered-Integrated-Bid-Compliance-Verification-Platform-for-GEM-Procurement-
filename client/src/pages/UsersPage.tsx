import React, { useEffect, useState } from 'react';
import { Users, Plus, Shield } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../context/ToastContext';

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  department: string | null;
  designation: string | null;
  isActive: boolean;
  role: { name: string; displayName: string };
}

interface RoleRow {
  id: string;
  name: string;
  displayName: string;
  description: string | null;
  permissions: Array<{ permission: { code: string; module: string } }>;
}

export function UsersPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('Password@123');
  const [roleName, setRoleName] = useState('EVALUATION_OFFICER');

  const load = async () => {
    const resp = await apiFetch<{ users: UserRow[]; roles: RoleRow[] }>('/api/admin/users');
    setUsers(resp.users);
    setRoles(resp.roles);
  };

  useEffect(() => {
    load();
  }, []);

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ email, fullName, password, roleName }),
      });
      showToast('success', 'User Created', `${email} assigned role ${roleName}`);
      setEmail('');
      setFullName('');
      load();
    } catch (err) {
      showToast('error', 'Error', err instanceof Error ? err.message : '');
    }
  };

  const toggleActive = async (u: UserRow) => {
    await apiFetch(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    load();
  };

  return (
    <div className="space-y-5">

      <form onSubmit={createUser} className="quantix-glass-card rounded-3xl p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold mb-1">Full Name</label>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs" required />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs" required />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs" required />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Role</label>
          <select value={roleName} onChange={(e) => setRoleName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs">
            <option value="SUPER_ADMIN">Super Admin</option>
            <option value="PROCUREMENT_OFFICER">Procurement Officer</option>
            <option value="EVALUATION_OFFICER">Evaluation Officer</option>
            <option value="VENDOR">Vendor</option>
          </select>
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#F0445E] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Add User
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 quantix-glass-card rounded-3xl p-5 space-y-2.5">
          <h2 className="font-display font-bold text-base mb-2">Platform Users ({users.length})</h2>
          {users.map((u) => (
            <div key={u.id} className="p-3 rounded-2xl bg-gray-50 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-bold">{u.fullName} <span className="text-gray-400 font-normal">({u.email})</span></p>
                <p className="text-[11px] text-[#477BFF] font-semibold">{u.role.displayName}</p>
              </div>
              <button
                onClick={() => toggleActive(u)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                  u.isActive ? 'bg-emerald-500/15 text-emerald-500' : 'bg-[#F0445E]/15 text-[#F0445E]'
                }`}
              >
                {u.isActive ? 'Active' : 'Suspended'}
              </button>
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 quantix-dark-card rounded-3xl p-5 space-y-3">
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#477BFF]" /> RBAC Role Matrix
          </h2>
          {roles.map((r) => (
            <div key={r.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
              <p className="text-xs font-bold text-slate-900">{r.displayName}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{r.description}</p>
              <div className="flex flex-wrap gap-1 mt-2">
                {r.permissions.map((p) => (
                  <span key={p.permission.code} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-700">
                    {p.permission.code}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
