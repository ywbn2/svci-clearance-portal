import React, { useState, useContext } from 'react';
import { supabase } from '../../supabaseClient';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { ModalPortal } from '../../components/Navigation';
import { KeyIcon } from '../../icons';
import bcrypt from 'bcryptjs';

// Validator-specific roles
const DEPT_SCOPED_ROLES = ['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'];
const GLOBAL_ROLES = ['Staff'];

// Returns the auto-assigned office for dept-scoped roles (mirrors signatory logic)
const getAutoOfficeForRole = (role) => {
  if (role === 'Dept. Dean') return 'Department Dean';
  if (role === 'Dept. Treasurer') return 'Department Treasurer';
  if (role === 'Dept. Governor') return 'Department Governor';
  if (role === 'Dept. Adviser') return 'Department Adviser';
  return null; // global roles: user picks office manually
};

const normDeptCode = (code) => (code || '').trim().toUpperCase();

const validatorHasSlot = (validators, { role, deptCode, excludeId }) =>
  validators.some(v =>
    v.id !== excludeId &&
    v.role === role &&
    normDeptCode(v.dept_code) === normDeptCode(deptCode)
  );

const ValidatorsPage = () => {
  const { adminUsers, validators, setValidators, showToast, showConfirm, logAction, currentUser, offices, officeCategories, departments, signatories, students } = useContext(AppContext);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ email: '', password: '', office: '', secret_key: '', role: 'Dept. Dean', dept_code: '' });
  const [showPassword, setShowPassword] = useState(false);

  const validatorList = validators;

  const isDeptScopedRole = DEPT_SCOPED_ROLES.includes(formData.role);

  const handleOpenModal = (user = null) => {
    setShowPassword(false);
    if (user) {
      setEditingId(user.id);
      const normalizedRole = DEPT_SCOPED_ROLES.includes(user.role)
        ? user.role
        : GLOBAL_ROLES.includes(user.role)
          ? user.role
          : 'Staff';
      const autoOffice = getAutoOfficeForRole(normalizedRole);
      setFormData({
        email: user.email,
        password: '',
        office: autoOffice || user.office || '',
        secret_key: '',
        role: normalizedRole,
        dept_code: DEPT_SCOPED_ROLES.includes(normalizedRole) ? (user.dept_code || '') : ''
      });
    } else {
      setEditingId(null);
      const defaultRole = 'Dept. Dean';
      setFormData({ email: '', password: '', office: getAutoOfficeForRole(defaultRole) || '', secret_key: '', role: defaultRole, dept_code: '' });
    }
    setShowModal(true);
  };

  const handleRoleChange = (newRole) => {
    const autoOffice = getAutoOfficeForRole(newRole);
    setFormData(prev => ({
      ...prev,
      role: newRole,
      dept_code: '',
      office: autoOffice || ''
    }));
  };

  const handleSave = async () => {
    const { email, password, office, secret_key, dept_code, role } = formData;
    const isEdit = !!editingId;
    if (!email || !office || (!isEdit && (!password || !secret_key))) {
      return showToast("Please fill out all required fields.", "error");
    }
    if (password && password.length < 8) {
      return showToast("Password must be at least 8 characters.", "error");
    }
    if (DEPT_SCOPED_ROLES.includes(role) && !dept_code) {
      return showToast(`A ${role} must be assigned to a department.`, "error");
    }

    const existingValidator = validators.find(v => v.id === editingId);
    const isKeepingSameOffice = isEdit && existingValidator && existingValidator.office === office;

    if (GLOBAL_ROLES.includes(role) && office && !isKeepingSameOffice) {
      const officeTakenByValidator = validators.some(v => v.id !== editingId && v.office === office);
      if (officeTakenByValidator) {
        return showToast(`The '${office}' office already has a validator assigned!`, "error");
      }
    }
    const emailToCheck = email.toLowerCase();
    const isEmailTakenByAdmin = adminUsers.some(u => u.email.toLowerCase() === emailToCheck);
    const isEmailTakenBySig = signatories.some(s => s.email.toLowerCase() === emailToCheck);
    const isEmailTakenByVal = validators.some(v => v.email.toLowerCase() === emailToCheck && v.id !== editingId);
    const isEmailTakenByStudent = students.some(s => s.id.toLowerCase() === emailToCheck || (s.email && s.email.toLowerCase() === emailToCheck));

    if (isEmailTakenByAdmin || isEmailTakenBySig || isEmailTakenByVal || isEmailTakenByStudent) {
      return showToast(`The email '${email}' is already registered in the system!`, "error");
    }

    // ── Enforce 1-per-dept-per-role uniqueness (validators + signatories) ──
    if (DEPT_SCOPED_ROLES.includes(role) && dept_code) {
      const existing = validators.find(v => v.id === editingId);
      const isKeepingSameSlot = isEdit && existing &&
        existing.role === role &&
        normDeptCode(existing.dept_code) === normDeptCode(dept_code);

      if (!isKeepingSameSlot && validatorHasSlot(validators, { role, deptCode: dept_code, excludeId: editingId })) {
        return showToast(
          `A validator with the ${role} role is already assigned to ${dept_code}. Choose a different role or department, or edit the existing validator account.`,
          "error"
        );
      }
      const signatoryHasDeptSlot = signatories.some(s =>
        s.role === role &&
        normDeptCode(s.dept_code) === normDeptCode(dept_code)
      );
      if (!isKeepingSameSlot && signatoryHasDeptSlot) {
        return showToast(
          role === 'Dept. Dean'
            ? `The ${dept_code} department already has a Dean signatory assigned!`
            : `There is already a ${role} signatory assigned to ${dept_code}!`,
          "error"
        );
      }
    }

    const rollback = [...validators];

    const finalDeptCode = DEPT_SCOPED_ROLES.includes(role) ? dept_code : null;
    const finalOffice = getAutoOfficeForRole(role) || office;
    
    const payload = { 
      email: formData.email, 
      office: finalOffice, 
      role: formData.role, 
      dept_code: finalDeptCode, 
      name: `Validator - ${finalOffice}` 
    };
    if (formData.password) payload.password = bcrypt.hashSync(formData.password, 10);
    if (formData.secret_key) payload.secret_key = bcrypt.hashSync(formData.secret_key, 10);

    if (editingId) {
      setValidators(validators.map(u => {
        if (u.id === editingId) {
          const next = { ...u, ...payload };
          if (!payload.password) next.password = u.password;
          if (!payload.secret_key) next.secret_key = u.secret_key;
          return next;
        }
        return u;
      }));
      const { error } = await supabase.from('validators').update(payload).eq('id', editingId);
      if (error) { setValidators(rollback); return showToast(`Failed: ${error.message}`, "error"); }
      setShowModal(false);
      showToast("Validator account updated.");
      logAction(currentUser, 'Edited Validator', `Updated validator: ${email} | Role: ${role}`);
    } else {
      const newId = `VAL-${crypto.randomUUID().split('-')[0].toUpperCase()}`;
      const newValidator = { id: newId, ...payload };
      setValidators([...validators, newValidator]);
      const { error } = await supabase.from('validators').insert([newValidator]);
      if (error) { setValidators(rollback); return showToast(`Failed: ${error.message}`, "error"); }
      setShowModal(false);
      showToast("New Validator account created successfully!");
      logAction(currentUser, 'Added Validator', `Created validator: ${email} | Role: ${role}`);
    }
  };

  const handleDelete = async (id) => {
    if (await showConfirm("Are you sure you want to delete this validator account?")) {
      const rollback = [...validators];
      setValidators(validators.filter(u => u.id !== id));
      const { error } = await supabase.from('validators').delete().eq('id', id);
      if (error) { setValidators(rollback); showToast(`Failed: ${error.message}`, "error"); }
      else showToast("Validator deleted.", "success");
    }
  };

  const getRoleBadgeClass = (role) => {
    if (role === 'Dept. Dean') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
    if (DEPT_SCOPED_ROLES.includes(role)) return 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400';
    return 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400';
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-black text-slate-800 dark:text-white">Validators</h2>
          <p className="text-slate-500 dark:text-slate-400">Manage validator accounts and their assigned offices</p>
        </div>
        <button onClick={() => handleOpenModal()} className="bg-cyan-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-cyan-700 transition shadow-md">
          + Add Validator
        </button>
      </div>

      <Card>
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-bold text-lg text-slate-800 dark:text-white">Registered Validators</h3>
        </div>

        <div className="flex flex-col gap-6">
          {(() => {
            const groupedValidators = validatorList.reduce((acc, user) => {
              let group = 'School Clearance';
              const userDeptCode = user.dept_code || '';
              
              if (DEPT_SCOPED_ROLES.includes(user.role)) {
                if (userDeptCode) {
                  group = `${userDeptCode} Department`;
                }
              } else if (officeCategories[user.office]) {
                group = officeCategories[user.office];
              }
              
              if (!acc[group]) acc[group] = [];
              acc[group].push(user);
              return acc;
            }, {});

            const sortedGroups = Object.keys(groupedValidators).sort((a,b) => {
              if (a.includes('Department') && !b.includes('Department')) return -1;
              if (!a.includes('Department') && b.includes('Department')) return 1;
              return a.localeCompare(b);
            });

            if (sortedGroups.length === 0) {
              return <div className="text-center p-8 border dark:border-slate-700 rounded-lg text-slate-500 bg-slate-50 dark:bg-slate-800/30">No validators registered yet. Click "+ Add Validator" to get started.</div>;
            }

            return sortedGroups.map(group => (
              <div key={group} className="overflow-x-auto border dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/50 shadow-sm animate-fade-in">
                <div className="bg-slate-100 dark:bg-slate-900/80 p-4 border-b dark:border-slate-700 flex justify-between items-center">
                  <h3 className="font-black text-slate-800 dark:text-white uppercase tracking-widest text-xs flex items-center gap-2">
                    {group.includes('Department') ? <span className="text-violet-500 text-sm">🏢</span> : <span className="text-cyan-500 text-sm">🛡️</span>}
                    {group}
                  </h3>
                  <span className="bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-3 py-1 rounded-full text-[10px] font-bold">
                    {groupedValidators[group].length} ACCOUNT{groupedValidators[group].length !== 1 ? 'S' : ''}
                  </span>
                </div>
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 dark:bg-slate-900/40 border-b dark:border-slate-700 text-slate-600 dark:text-slate-400 text-[11px] uppercase tracking-wider">
                    <tr><th className="p-4 font-bold">Email</th><th className="p-4 font-bold">Role</th><th className="p-4 font-bold">Office</th><th className="p-4 font-bold">Secret Key</th><th className="p-4 font-bold text-center">Actions</th></tr>
                  </thead>
                  <tbody className="text-slate-700 dark:text-slate-300">
                    {groupedValidators[group].map((user) => {
                       const userDeptCode = user.dept_code || '';
                       return (
                      <tr key={user.id} className="border-b last:border-0 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                        <td className="p-4 text-slate-700 dark:text-slate-200">{user.email}</td>
                        <td className="p-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`py-1 px-2 rounded-md text-xs font-bold ${getRoleBadgeClass(user.role)}`}>
                              {user.role || 'Validator'}
                            </span>
                            {DEPT_SCOPED_ROLES.includes(user.role) && userDeptCode ? (
                                <span className="bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400 px-2 py-0.5 rounded text-[10px] font-black">
                                  {userDeptCode}
                                </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className="bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 py-1 px-2 rounded-md text-xs font-bold">{user.office || '—'}</span>
                            <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                              {officeCategories[user.office] || (DEPT_SCOPED_ROLES.includes(user.role) || user.office === "Dean's Office" ? 'School Clearance' : 'Unassigned')}
                            </span>
                          </div>
                        </td>
                        <td className="p-4 font-mono text-xs text-slate-500">{user.secret_key ? '••••••••' : '—'}</td>
                        <td className="p-4 text-center space-x-3">
                          <button onClick={() => handleOpenModal(user)} className="text-[#092B9C] dark:text-blue-400 font-bold hover:underline">Edit</button>
                          <button onClick={() => handleDelete(user.id)} className="text-rose-500 font-bold hover:underline">Delete</button>
                        </td>
                      </tr>
                    )})}
                  </tbody>
                </table>
              </div>
            ));
          })()}
        </div>
      </Card>

      {showModal && (
        <ModalPortal>
          <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.30)', overflowY: 'auto' }} className="flex items-start sm:items-center justify-center p-4 py-6 animate-fade-in">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 rounded-[2rem] shadow-[0_30px_60px_rgba(0,0,0,0.12)] border border-slate-200/50 dark:border-slate-800/50">
              <h2 className="text-2xl font-black mb-2 text-slate-800 dark:text-white">{editingId ? 'Edit Validator' : 'Add Validator Account'}</h2>
              <p className="text-slate-600 dark:text-slate-300 mb-6">{editingId ? 'Update validator details.' : 'Create a new validator account and assign to an office.'}</p>

              <div className="space-y-4 mb-6">
                {/* Email */}
                <input type="email" placeholder="Email Address" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500" />

                {/* Password */}
                <div className="relative">
                  <input type={showPassword ? "text" : "password"} placeholder="Password" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 pr-16" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-3.5 text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 uppercase">{showPassword ? "HIDE" : "SHOW"}</button>
                </div>

                {/* Role Selector */}
                <div>
                  <label className="block text-xs font-black uppercase text-slate-500 mb-1.5">Role</label>
                  <select
                    value={formData.role}
                    onChange={e => handleRoleChange(e.target.value)}
                    className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    <optgroup label="Department Scoped Roles" className="font-black text-[#092B9C] dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20">
                      <option value="Dept. Dean" className="font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-900">Dept. Dean</option>
                      <option value="Dept. Treasurer" className="font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-900">Dept. Treasurer</option>
                      <option value="Dept. Governor" className="font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-900">Dept. Governor</option>
                      <option value="Dept. Adviser" className="font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-900">Dept. Adviser</option>
                    </optgroup>
                    <optgroup label="Global Roles" className="font-black text-slate-500 bg-slate-100 dark:bg-slate-800">
                      <option value="Staff" className="font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-900">Staff</option>
                    </optgroup>
                  </select>
                </div>

                {/* Office — auto-assigned badge for dept roles, picker for global */}
                {isDeptScopedRole ? (
                  <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex items-center gap-3">
                    <span className="text-xs font-black text-slate-400 uppercase tracking-wider">Office</span>
                    <span className="bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 px-3 py-1 rounded-lg text-sm font-bold flex items-center gap-1.5">
                      🔒 {getAutoOfficeForRole(formData.role)}
                      <span className="text-[10px] text-slate-400 font-normal">(auto-assigned)</span>
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase ml-1">Assigned Office</label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 ml-1">
                      Only one validator per office. Offices with a signatory can still be selected for a validator.
                    </p>
                    <select value={formData.office} onChange={e => setFormData({ ...formData, office: e.target.value })} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500">
                      <option value="" disabled>Select Office</option>
                      {offices.filter(o => officeCategories[o] === 'School Clearance' || !officeCategories[o]).length > 0 && (
                        <optgroup label="School Clearance">
                          {offices.filter(o => officeCategories[o] === 'School Clearance' || !officeCategories[o]).map(o => {
                            const assignedVals = validators.filter(v => v.office === o && v.id !== editingId);
                            const assignedSigs = signatories.filter(s => s.office === o);
                            const validatorTaken = assignedVals.length > 0;
                            let statusTitle = '';
                            if (validatorTaken) {
                              statusTitle = ` (Assigned to ${assignedVals[0]?.email || assignedVals[0]?.name || 'another validator'})`;
                            } else if (assignedSigs.length > 0) {
                              statusTitle = ` (Signatory: ${assignedSigs[0]?.email || assignedSigs[0]?.name || 'assigned'})`;
                            }
                            return (
                              <option key={o} value={o} disabled={validatorTaken} className={validatorTaken ? 'italic text-slate-400' : ''}>
                                {o}{statusTitle}
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
                      {offices.filter(o => officeCategories[o] === 'SSG Clearance').length > 0 && (
                        <optgroup label="SSG Clearance">
                          {offices.filter(o => officeCategories[o] === 'SSG Clearance').map(o => {
                            const assignedVals = validators.filter(v => v.office === o && v.id !== editingId);
                            const assignedSigs = signatories.filter(s => s.office === o);
                            const validatorTaken = assignedVals.length > 0;
                            let statusTitle = '';
                            if (validatorTaken) {
                              statusTitle = ` (Assigned to ${assignedVals[0]?.email || assignedVals[0]?.name || 'another validator'})`;
                            } else if (assignedSigs.length > 0) {
                              statusTitle = ` (Signatory: ${assignedSigs[0]?.email || assignedSigs[0]?.name || 'assigned'})`;
                            }
                            return (
                              <option key={o} value={o} disabled={validatorTaken} className={validatorTaken ? 'italic text-slate-400' : ''}>
                                {o}{statusTitle}
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
                    </select>
                  </div>
                )}

                {/* Department Picker — shown for dept-scoped roles */}
                {isDeptScopedRole && (
                  <div className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-700 rounded-xl p-4 space-y-2 animate-fade-in">
                    <label className="block text-sm font-black text-emerald-700 dark:text-emerald-400">
                      Assign to Department <span className="text-rose-500">*</span>
                    </label>
                    <p className="text-xs text-emerald-600 dark:text-emerald-500">
                      Only one account per role per department. Departments with an existing signatory or validator for this role cannot be selected.
                    </p>
                    <select
                      value={formData.dept_code}
                      onChange={e => setFormData({ ...formData, dept_code: e.target.value })}
                      className="w-full p-3 border border-emerald-300 dark:border-emerald-600 rounded-xl bg-white dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="" disabled>Select Department</option>
                      {departments.map(d => {
                        const validatorTaken = validatorHasSlot(validators, {
                          role: formData.role,
                          deptCode: d.code,
                          excludeId: editingId,
                        });
                        const signatoryTaken = signatories.some(s =>
                          s.role === formData.role &&
                          normDeptCode(s.dept_code) === normDeptCode(d.code)
                        );
                        const isCurrentDept = editingId && normDeptCode(formData.dept_code) === normDeptCode(d.code);
                        const isTaken = (validatorTaken || signatoryTaken) && !isCurrentDept;
                        let suffix = '';
                        if (validatorTaken) suffix = ' — Validator already assigned';
                        else if (signatoryTaken) suffix = ' — Signatory already assigned';
                        return (
                          <option
                            key={d.id}
                            value={d.code}
                            disabled={isTaken}
                            className={isTaken ? 'text-slate-400 italic' : ''}
                          >
                            {d.name} ({d.code}){suffix}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {/* Secret Key */}
                <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-700 rounded-xl p-4 space-y-2">
                  <label className="block text-sm font-black text-amber-700 dark:text-amber-400 flex items-center gap-2">
                    <KeyIcon className="w-4 h-4" /> Secret Key <span className="text-rose-500">*</span>
                  </label>
                  <p className="text-xs text-amber-600 dark:text-amber-500">Required when the validator approves a student's clearance.</p>
                  <input type="text" placeholder="e.g. VAL-2024-REC" value={formData.secret_key} onChange={e => setFormData({ ...formData, secret_key: e.target.value })} className="w-full p-3 border border-amber-300 dark:border-amber-600 rounded-xl bg-white dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono tracking-widest" />
                </div>
              </div>

              <div className="flex gap-4">
                <button onClick={() => setShowModal(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition">Cancel</button>
                <button onClick={handleSave} className="flex-1 py-3 bg-cyan-600 text-white font-bold rounded-xl shadow-md hover:bg-cyan-700 transition">{editingId ? 'Save Changes' : 'Create Validator'}</button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default ValidatorsPage;
