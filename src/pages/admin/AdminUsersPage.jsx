import React, { useState, useContext } from 'react';
import { supabase } from '../../supabaseClient';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { ModalPortal } from '../../components/Navigation';
import bcrypt from 'bcryptjs';

const AdminPage = () => {
  const { adminUsers, setAdminUsers, signatories, validators, students, showToast, showConfirm, currentUser, setCurrentUser } = useContext(AppContext);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ name: '', email: '', password: '', role: 'Admin' });
  const [showPassword, setShowPassword] = useState(false);

  const handleOpenModal = (user = null, defaultRole = 'Admin') => {
    if (user) {
      setEditingId(user.id);
      setFormData({ name: user.name, email: user.email, password: '', role: user.role });
    } else {
      setEditingId(null);
      setFormData({ name: '', email: '', password: '', role: defaultRole });
    }
    setShowModal(true);
  };

  const isSuperAdmin = currentUser?.role === 'Super Admin';
  const superAdminCount = adminUsers.filter(u => u.role === 'Super Admin').length;

  const handleSave = async () => {
    const isEdit = !!editingId;
    if (!formData.name?.trim() || !formData.email?.trim() || (!isEdit && !formData.password) || !formData.role) {
      return showToast("Please fill out all required fields.", "error");
    }

    const targetAdmin = isEdit ? adminUsers.find(u => u.id === editingId) : null;
    if (!isSuperAdmin && (formData.role === 'Super Admin' || targetAdmin?.role === 'Super Admin')) {
      return showToast("Only a Super Admin can create or modify Super Admin accounts.", "error");
    }
    if (isEdit && targetAdmin?.role === 'Super Admin' && formData.role !== 'Super Admin' && superAdminCount <= 1) {
      return showToast("Cannot demote the last remaining Super Admin.", "error");
    }
    if (formData.password && formData.password.length < 8) {
      return showToast("Password must be at least 8 characters.", "error");
    }

    const emailToCheck = formData.email.trim().toLowerCase();
    const isEmailTakenByAdmin = adminUsers.some(u => u.email.toLowerCase() === emailToCheck && u.id !== editingId);
    const isEmailTakenBySig = signatories.some(s => s.email.toLowerCase() === emailToCheck);
    const isEmailTakenByVal = validators.some(v => v.email.toLowerCase() === emailToCheck);
    const isEmailTakenByStudent = students.some(s => s.id.toLowerCase() === emailToCheck || (s.email && s.email.toLowerCase() === emailToCheck));

    if (isEmailTakenByAdmin || isEmailTakenBySig || isEmailTakenByVal || isEmailTakenByStudent) {
      return showToast(`The email '${formData.email}' is already registered in the system!`, "error");
    }

    const rollback = [...adminUsers];
    const rollbackCurrentUser = currentUser ? { ...currentUser } : null;

    const payload = {
      name: formData.name.trim(),
      email: emailToCheck,
      role: formData.role
    };
    if (formData.password) {
      payload.password = bcrypt.hashSync(formData.password, 10);
    }

    if (editingId) {
      const { error } = await supabase.from('admin_users').update(payload).eq('id', editingId);
      if (error) {
        setAdminUsers(rollback);
        if (editingId === currentUser?.id && rollbackCurrentUser) setCurrentUser(rollbackCurrentUser);
        return showToast(`Failed: ${error.message}`, "error");
      }
      setAdminUsers(adminUsers.map(u => {
        if (u.id === editingId) {
          const next = { ...u, ...payload };
          if (!payload.password) next.password = u.password;
          return next;
        }
        return u;
      }));
      if (editingId === currentUser?.id) {
        const { password: _omitPw, ...safeProfile } = payload;
        setCurrentUser(prev => (prev ? { ...prev, ...safeProfile } : null));
      }
      setShowModal(false);
      showToast("Admin access settings updated.");
    } else {
      const newId = `ADM-${crypto.randomUUID().split('-')[0].toUpperCase()}`;
      const newAdmin = { id: newId, ...payload };
      const { error } = await supabase.from('admin_users').insert([newAdmin]);
      if (error) {
        setAdminUsers(rollback);
        return showToast(`Failed: ${error.message}`, "error");
      }
      setAdminUsers([...adminUsers, newAdmin]);
      setShowModal(false);
      showToast("New Administrator created successfully!");
    }
  };

  const handleDelete = async (id) => {
    const target = adminUsers.find(u => u.id === id);
    if (!target) return;
    if (target.id === currentUser?.id) {
      return showToast("You cannot delete your own active account.", "error");
    }
    if (target.role === 'Super Admin') {
      if (!isSuperAdmin) return showToast("Only a Super Admin can delete a Super Admin account.", "error");
      if (superAdminCount <= 1) return showToast("Cannot delete the last remaining Super Admin.", "error");
    }
    if (await showConfirm("Are you sure you want to delete this admin account?")) {
      const rollback = [...adminUsers];
      setAdminUsers(adminUsers.filter(u => u.id !== id));
      const { error } = await supabase.from('admin_users').delete().eq('id', id);
      if (error) { setAdminUsers(rollback); showToast(`Failed: ${error.message}`, "error"); }
      else showToast("Administrator deleted.", "error");
    }
  };

  const getRoleBadge = (role) => {
    if (role === 'Super Admin') return 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400';
    return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400';
  };

  const adminList = adminUsers.filter(u => u.role === 'Admin' || u.role === 'Super Admin');

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-black text-slate-800 dark:text-white">Admin Accounts</h2>
          <p className="text-slate-500 dark:text-slate-400">Manage super-users and system access levels</p>
        </div>
        <div className="flex gap-3">
          {isSuperAdmin && (
            <button onClick={() => handleOpenModal(null, 'Super Admin')} className="bg-purple-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-purple-700 transition shadow-md">+ Add Super Admin</button>
          )}
          <button onClick={() => handleOpenModal()} className="bg-[#092B9C] text-white px-4 py-2 rounded-lg font-bold hover:bg-blue-800 transition shadow-md">+ Add Admin</button>
        </div>
      </div>

      <Card>
        <div className="overflow-x-auto border dark:border-slate-700 rounded-lg">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-100 dark:bg-slate-900/80 border-b dark:border-slate-700 text-slate-800 dark:text-slate-200">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="text-slate-700 dark:text-slate-300">
              {adminList.map((user) => {
                const isLastSuperAdmin = user.role === 'Super Admin' && superAdminCount <= 1;
                const isSelf = user.id === currentUser?.id;
                const canModifyRow = isSuperAdmin || user.role !== 'Super Admin';
                const canDeleteRow = canModifyRow && !isLastSuperAdmin && !isSelf;
                return (
                  <tr key={user.id} className="border-b dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                    <td className="p-4 font-bold text-slate-900 dark:text-white">{user.name}</td>
                    <td className="p-4 text-slate-500">{user.email}</td>
                    <td className="p-4">
                      <span className={`py-1 px-2 rounded-md text-xs font-bold ${getRoleBadge(user.role)}`}>{user.role}</span>
                    </td>
                    <td className="p-4 text-center space-x-3">
                      {canModifyRow ? (
                        <button onClick={() => handleOpenModal(user)} className="text-[#092B9C] dark:text-blue-400 font-bold hover:underline">Edit</button>
                      ) : (
                        <span className="text-slate-400 text-xs font-bold cursor-not-allowed uppercase" title="Only Super Admins can edit Super Admin accounts">Protected</span>
                      )}
                      {canDeleteRow ? (
                        <button onClick={() => handleDelete(user.id)} className="text-rose-500 font-bold hover:underline">Delete</button>
                      ) : (
                        <span className="text-slate-400 text-xs font-bold cursor-not-allowed uppercase" title={isLastSuperAdmin ? "Last Super Admin cannot be deleted" : "Account cannot be deleted"}>Protected</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {adminList.length === 0 && (
                <tr><td colSpan="4" className="p-4 text-center text-slate-500">No admins registered yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {showModal && (
        <ModalPortal>
          <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.30)', overflowY: 'auto' }} className="flex items-start sm:items-center justify-center p-4 py-6 animate-fade-in">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 rounded-[2rem] shadow-[0_30px_60px_rgba(0,0,0,0.12)] border border-slate-200/50 dark:border-slate-800/50">
              <h2 className="text-2xl font-black mb-2 text-slate-800 dark:text-white">{editingId ? 'Edit Admin' : (formData.role === 'Super Admin' ? 'Add Super Admin' : 'Add Admin')}</h2>
              <p className="text-slate-600 dark:text-slate-300 mb-6">{editingId ? 'Modify existing admin permissions.' : 'Create a new admin account.'}</p>
              <div className="space-y-4 mb-6">
                <input type="text" placeholder="Full Name" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]" />
                <input type="email" placeholder="Email Address" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]" />
                <div className="relative">
                  <input type={showPassword ? "text" : "password"} placeholder="Password" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C] pr-16" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-3.5 text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 uppercase">{showPassword ? "HIDE" : "SHOW"}</button>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase ml-1">Account Role</label>
                  <select
                    value={formData.role}
                    disabled={!isSuperAdmin || (superAdminCount <= 1 && adminUsers.find(u => u.id === editingId)?.role === 'Super Admin')}
                    onChange={e => setFormData({ ...formData, role: e.target.value })}
                    className={`w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C] ${(!isSuperAdmin || (superAdminCount <= 1 && adminUsers.find(u => u.id === editingId)?.role === 'Super Admin')) ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <option value="Admin">Admin</option>
                    {isSuperAdmin && <option value="Super Admin">Super Admin</option>}
                  </select>
                  {superAdminCount <= 1 && adminUsers.find(u => u.id === editingId)?.role === 'Super Admin' && (
                    <p className="text-[10px] text-amber-600 font-bold ml-1 uppercase">Last remaining Super Admin role is protected</p>
                  )}
                </div>
              </div>
              <div className="flex gap-4">
                <button onClick={() => setShowModal(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition">Cancel</button>
                <button onClick={handleSave} className="flex-1 py-3 bg-[#092B9C] text-white font-bold rounded-xl shadow-md hover:bg-blue-800 transition">{editingId ? 'Save Changes' : (formData.role === 'Super Admin' ? 'Create Super Admin' : 'Create Admin')}</button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default AdminPage;
