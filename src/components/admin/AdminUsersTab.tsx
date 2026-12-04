import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Mail,
  MessageSquare,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { User } from '../../types';

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
  let out = 'Pa';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const AdminUsersTab: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  // Create / Edit Modal
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formData, setFormData] = useState({
    username: '',
    full_name: '',
    email: '',
    department: 'Operaciones',
    shift_label: '08:00 - 17:00',
    role: 'user' as 'user' | 'admin',
    active: true,
    password: '',
  });
  const [formError, setFormError] = useState('');

  // Password Manager Modal (Change, Validate Previous, Reveal Audit, Send Credentials)
  const [pwdUser, setPwdUser] = useState<User | null>(null);
  const [pwdTab, setPwdTab] = useState<'change' | 'validate' | 'send'>('change');
  const [newPassword, setNewPassword] = useState('');
  const [changeReason, setChangeReason] = useState('Solicitud del colaborador');
  const [candidatePassword, setCandidatePassword] = useState('');
  const [validationResult, setValidationResult] = useState<{
    match: boolean;
    status: string;
    message: string;
  } | null>(null);
  const [history, setHistory] = useState<
    { id: number; changed_by: string; reason: string; is_current: boolean; created_at: string }[]
  >([]);
  const [dispatches, setDispatches] = useState<
    { id: number; channel: string; sent_by: string; note: string; created_at: string }[]
  >([]);

  // Reveal vault with admin re-auth
  const [adminPwdForReveal, setAdminPwdForReveal] = useState('');
  const [revealedList, setRevealedList] = useState<
    { id: number; password: string; is_current: boolean; reason: string; created_at: string }[]
  >([]);
  const [revealError, setRevealError] = useState('');

  // Send credentials
  const [sendNote, setSendNote] = useState('');
  const [generatedMsg, setGeneratedMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ users: User[] }>('/api/admin/users');
      setUsers(res.users || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function openCreate() {
    setEditingUser(null);
    setFormData({
      username: '',
      full_name: '',
      email: '',
      department: 'Operaciones',
      shift_label: '08:00 - 17:00',
      role: 'user',
      active: true,
      password: generateStrongPassword(),
    });
    setFormError('');
    setShowFormModal(true);
  }

  function openEdit(u: User) {
    setEditingUser(u);
    setFormData({
      username: u.username,
      full_name: u.full_name,
      email: u.email,
      department: u.department,
      shift_label: u.shift_label,
      role: u.role,
      active: u.active,
      password: '',
    });
    setFormError('');
    setShowFormModal(true);
  }

  async function saveUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    try {
      if (editingUser) {
        await apiFetch(`/api/admin/users/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify(formData),
        });
        setBanner(`Usuario "${formData.full_name}" actualizado correctamente.`);
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify(formData),
        });
        setBanner(
          `Usuario "${formData.username}" creado. Contraseña inicial: ${formData.password}`
        );
      }
      setShowFormModal(false);
      await loadUsers();
    } catch (err: any) {
      setFormError(err.message || 'Error al guardar usuario');
    }
  }

  async function openPasswordManager(u: User, initialTab: 'change' | 'validate' | 'send' = 'change') {
    setPwdUser(u);
    setPwdTab(initialTab);
    setNewPassword(generateStrongPassword());
    setChangeReason('Actualización de clave por Administrador');
    setCandidatePassword('');
    setValidationResult(null);
    setAdminPwdForReveal('');
    setRevealedList([]);
    setRevealError('');
    setGeneratedMsg('');
    setSendNote('');
    setCopied(false);

    try {
      const res = await apiFetch<{ history: any[]; dispatches: any[] }>(
        `/api/admin/users/${u.id}/password-history`
      );
      setHistory(res.history || []);
      setDispatches(res.dispatches || []);
    } catch {
      setHistory([]);
      setDispatches([]);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!pwdUser) return;
    try {
      await apiFetch(`/api/admin/users/${pwdUser.id}/password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword, reason: changeReason }),
      });
      setBanner(`Contraseña de ${pwdUser.full_name} actualizada. La clave anterior quedó archivada para validación.`);
      await loadUsers();
      await openPasswordManager(pwdUser, 'send');
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleValidatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!pwdUser || !candidatePassword) return;
    try {
      const res = await apiFetch<{ match: boolean; status: string; message: string }>(
        `/api/admin/users/${pwdUser.id}/validate-password`,
        {
          method: 'POST',
          body: JSON.stringify({ candidatePassword }),
        }
      );
      setValidationResult(res);
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleRevealVault(e: React.FormEvent) {
    e.preventDefault();
    if (!pwdUser) return;
    setRevealError('');
    try {
      const res = await apiFetch<{ history: any[] }>(
        `/api/admin/users/${pwdUser.id}/reveal-passwords`,
        {
          method: 'POST',
          body: JSON.stringify({ adminPassword: adminPwdForReveal }),
        }
      );
      setRevealedList(res.history || []);
      setAdminPwdForReveal('');
    } catch (err: any) {
      setRevealError(err.message);
    }
  }

  async function handleSendCredentials(channel: 'correo' | 'whatsapp' | 'copiado') {
    if (!pwdUser) return;
    try {
      const res = await apiFetch<{ messageText: string; email: string }>(
        `/api/admin/users/${pwdUser.id}/send-credentials`,
        {
          method: 'POST',
          body: JSON.stringify({ channel, note: sendNote }),
        }
      );
      setGeneratedMsg(res.messageText);

      if (channel === 'copiado') {
        await navigator.clipboard.writeText(res.messageText).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } else if (channel === 'correo') {
        const subj = encodeURIComponent('Tus credenciales de acceso · PausaActiva');
        const body = encodeURIComponent(res.messageText);
        window.open(`mailto:${res.email || ''}?subject=${subj}&body=${body}`, '_blank');
      } else if (channel === 'whatsapp') {
        window.open(`https://wa.me/?text=${encodeURIComponent(res.messageText)}`, '_blank');
      }

      const histRes = await apiFetch<{ history: any[]; dispatches: any[] }>(
        `/api/admin/users/${pwdUser.id}/password-history`
      );
      setDispatches(histRes.dispatches || []);
      await loadUsers();
    } catch (err: any) {
      alert(err.message);
    }
  }

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.full_name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.department.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {banner && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center justify-between gap-3">
          <span className="font-medium">{banner}</span>
          <button onClick={() => setBanner('')} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base">
              Gestión Exclusiva de Usuarios y Claves
            </h3>
            <p className="text-xs text-slate-500">
              Solo el Administrador puede crear cuentas, modificar datos, cambiar contraseñas,
              validar claves anteriores o enviar credenciales.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar usuario o área..."
                className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs w-48 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Agregar Usuario
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Colaborador</th>
                <th className="py-3 px-4">Usuario / Correo</th>
                <th className="py-3 px-4">Área y Turno</th>
                <th className="py-3 px-4">Rol / Estado</th>
                <th className="py-3 px-4">Historial Claves</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    Cargando usuarios...
                  </td>
                </tr>
              ) : (
                filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{u.full_name}</div>
                      <div className="text-[11px] text-slate-400">
                        Último acceso: {formatDateTime(u.last_login_at)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono-num text-xs font-bold text-slate-700">
                        {u.username}
                      </div>
                      <div className="text-xs text-slate-500">{u.email || 'Sin correo'}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-semibold text-slate-700">{u.department}</div>
                      <div className="text-[11px] text-slate-400">{u.shift_label}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            u.role === 'admin'
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {u.role === 'admin' ? 'Admin' : 'Usuario'}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            u.active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {u.active ? 'Activo' : 'Inactivo'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      <div>{u.password_history_count || 1} registro(s)</div>
                      {u.last_dispatch && (
                        <div className="text-[10px] text-teal-700">
                          Enviada vía {u.last_dispatch.channel}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openEdit(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Editar
                        </button>
                        <button
                          onClick={() => openPasswordManager(u, 'change')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-bold text-teal-800 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Claves y Envío
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit User Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={saveUser}
            className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-slate-900 text-lg">
                {editingUser ? `Modificar a ${editingUser.full_name}` : 'Crear Nuevo Usuario'}
              </h4>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-bold text-slate-700">Nombre completo *</label>
                <input
                  required
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Usuario de ingreso *</label>
                <input
                  required
                  disabled={Boolean(editingUser)}
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  placeholder="ej. juan.perez"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Correo electrónico</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="nombre@empresa.com"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Área / Departamento</label>
                <input
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Horario / Turno</label>
                <input
                  value={formData.shift_label}
                  onChange={(e) => setFormData({ ...formData, shift_label: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Rol del sistema</label>
                <select
                  value={formData.role}
                  onChange={(e) =>
                    setFormData({ ...formData, role: e.target.value as 'user' | 'admin' })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="user">Usuario Normal (Colaborador)</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
            </div>

            {!editingUser ? (
              <div>
                <label className="text-xs font-bold text-slate-700">Contraseña inicial *</label>
                <div className="mt-1 flex gap-2">
                  <input
                    required
                    minLength={6}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 font-mono-num text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({ ...formData, password: generateStrongPassword() })
                    }
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Generar
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={formData.active}
                  onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  className="accent-teal-600 w-4 h-4"
                />
                Cuenta activa (permitir inicio de sesión)
              </label>
            )}

            {formError && (
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold">
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                {editingUser ? 'Guardar Cambios' : 'Crear Usuario'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Password Management / Previous Key Validator / Send Credentials Modal */}
      {pwdUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="font-extrabold text-slate-900">
                  Gestión de Claves · {pwdUser.full_name}
                </h4>
                <p className="text-xs text-slate-500">
                  Usuario: <strong className="font-mono-num">{pwdUser.username}</strong> ·{' '}
                  {pwdUser.email || 'Sin correo'}
                </p>
              </div>
              <button
                onClick={() => setPwdUser(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-4 flex gap-2 border-b border-slate-100">
              {(
                [
                  ['change', 'Cambiar Clave'],
                  ['validate', 'Validar Clave Anterior / Historial'],
                  ['send', 'Enviar Credenciales'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setPwdTab(key)}
                  className={`pb-3 px-3 text-xs font-bold border-b-2 transition cursor-pointer ${
                    pwdTab === key
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {pwdTab === 'change' && (
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-100 text-xs text-teal-900">
                    Al asignar una nueva contraseña, la clave anterior se guarda automáticamente en
                    el historial cifrado para que puedas validarla en el futuro si el colaborador la
                    confunde.
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700">Nueva contraseña *</label>
                    <div className="mt-1 flex gap-2">
                      <input
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 font-mono-num text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setNewPassword(generateStrongPassword())}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        Generar
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700">Motivo del cambio</label>
                    <input
                      value={changeReason}
                      onChange={(e) => setChangeReason(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold cursor-pointer"
                  >
                    Guardar Nueva Contraseña
                  </button>
                </form>
              )}

              {pwdTab === 'validate' && (
                <div className="space-y-5">
                  {/* Validator form */}
                  <form
                    onSubmit={handleValidatePassword}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <ShieldCheck className="w-4 h-4 text-teal-600" />
                      Validador de Clave Actual o Anterior
                    </div>
                    <p className="text-xs text-slate-500">
                      Escribe la clave que el usuario indica tener para validar si es su clave actual
                      o una contraseña anterior registrada en su historial.
                    </p>
                    <div className="flex gap-2">
                      <input
                        required
                        value={candidatePassword}
                        onChange={(e) => setCandidatePassword(e.target.value)}
                        placeholder="Ej. ClaveAntigua123! o Usuario2026!"
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono-num text-xs"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Validar
                      </button>
                    </div>

                    {validationResult && (
                      <div
                        className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2 ${
                          validationResult.status === 'current'
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                            : validationResult.status === 'previous'
                              ? 'bg-amber-50 border border-amber-200 text-amber-900'
                              : 'bg-rose-50 border border-rose-200 text-rose-800'
                        }`}
                      >
                        {validationResult.match ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{validationResult.message}</span>
                      </div>
                    )}
                  </form>

                  {/* Audit history */}
                  <div className="space-y-2">
                    <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Historial de Cambios de Clave ({history.length})
                    </h5>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                      {history.map((h) => (
                        <div
                          key={h.id}
                          className="p-3 flex items-center justify-between text-xs bg-white"
                        >
                          <div>
                            <span
                              className={`font-bold px-2 py-0.5 rounded mr-2 ${
                                h.is_current
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {h.is_current ? 'ACTUAL' : 'ANTERIOR'}
                            </span>
                            <span className="font-semibold text-slate-800">{h.reason}</span>
                            <span className="text-slate-400"> · por {h.changed_by}</span>
                          </div>
                          <span className="font-mono-num text-[11px] text-slate-500">
                            {formatDateTime(h.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Admin re-auth to reveal encrypted vault */}
                  <form
                    onSubmit={handleRevealVault}
                    className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                      <Eye className="w-4 h-4 text-indigo-600" />
                      Consultar Clave Actual / Anterior (Bóveda Cifrada AES-256)
                    </div>
                    <p className="text-[11px] text-indigo-800/80">
                      Por seguridad, confirma tu propia contraseña de Administrador para visualizar
                      las claves anteriores y actual de este usuario.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        required
                        value={adminPwdForReveal}
                        onChange={(e) => setAdminPwdForReveal(e.target.value)}
                        placeholder="Tu contraseña de Administrador (ej. Admin2026!)"
                        className="flex-1 px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Revelar Bóveda
                      </button>
                    </div>
                    {revealError && (
                      <div className="text-xs font-semibold text-rose-600">{revealError}</div>
                    )}
                    {revealedList.length > 0 && (
                      <div className="space-y-1.5 pt-2">
                        {revealedList.map((r) => (
                          <div
                            key={r.id}
                            className="p-2.5 rounded-xl bg-white border border-indigo-100 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded mr-2 ${
                                  r.is_current
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {r.is_current ? 'ACTUAL' : 'ANTERIOR'}
                              </span>
                              <span className="font-mono-num font-bold text-slate-900 select-all">
                                {r.password}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {formatDateTime(r.created_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </form>
                </div>
              )}

              {pwdTab === 'send' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700">
                      Nota adicional para el colaborador (opcional)
                    </label>
                    <input
                      value={sendNote}
                      onChange={(e) => setSendNote(e.target.value)}
                      placeholder="Ej. Por favor ingresa antes de las 8:00 AM..."
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div className="grid sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSendCredentials('copiado')}
                      className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copied ? '¡Copiado!' : 'Generar y Copiar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendCredentials('correo')}
                      className="py-2.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Enviar por Correo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendCredentials('whatsapp')}
                      className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Enviar WhatsApp
                    </button>
                  </div>

                  {generatedMsg && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[11px] font-bold text-slate-500 uppercase mb-1.5">
                        Mensaje de credenciales generado
                      </div>
                      <pre className="text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
                        {generatedMsg}
                      </pre>
                    </div>
                  )}

                  {dispatches.length > 0 && (
                    <div className="space-y-2">
                      <h5 className="text-xs font-bold text-slate-500 uppercase">
                        Registro de Envíos Recientes
                      </h5>
                      <div className="space-y-1.5">
                        {dispatches.slice(0, 5).map((d) => (
                          <div
                            key={d.id}
                            className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs"
                          >
                            <span className="flex items-center gap-1.5 text-slate-700">
                              <Send className="w-3 h-3 text-teal-600" />
                              Enviado vía <strong>{d.channel}</strong> por {d.sent_by}
                            </span>
                            <span className="font-mono-num text-[11px] text-slate-400">
                              {formatDateTime(d.created_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
