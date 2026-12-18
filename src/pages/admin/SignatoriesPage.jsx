import React, { useState, useEffect, useContext } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import { DashboardIcon, StudentsIcon, PenIcon, ShieldIcon, BookIcon, BuildingIcon, FileCheckIcon, FileTextIcon, SunIcon, MoonIcon, CheckCircleIcon, XCircleIcon, AlertTriangleIcon, CalendarIcon, UserIcon, KeyIcon, LogOutIcon, EyeIcon, EyeOffIcon, PlusIcon, SaveIcon, Trash2Icon, FileSignatureIcon, UploadIcon, DownloadIcon, ChevronRightIcon, SearchIcon, MenuIcon, XIcon, SettingsIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { Modal, ModalPortal } from '../../components/Navigation';
import { getScopedOfficeName, resolveStudentDeptCode } from '../../utils/helpers';
import bcrypt from 'bcryptjs';

const normDeptCode = (code) => (code || '').trim().toUpperCase();

const isGlobalSignatoryRole = (role) => role === 'Staff' || role === 'Admin';

const normalizeSignatoryRole = (role) => (role === 'Admin' ? 'Staff' : (role || 'Staff'));

const signatoryHasSlot = (signatories, { role, deptCode, office, excludeId, isDeptSpecific }) =>
  signatories.some(s => {
    if (s.id === excludeId) return false;
    if (role === 'Validator') return s.office === office && s.role === 'Validator';
    if (s.role === 'Validator') return false;
    if (role === 'Dept. Dean') return s.role === 'Dept. Dean' && normDeptCode(s.dept_code) === normDeptCode(deptCode);
    if (isDeptSpecific) return s.office === office && normDeptCode(s.dept_code) === normDeptCode(deptCode);
    return s.office === office;
  });

const SignatoriesPage = () => {
  const { offices, setOffices, officeCategories, setOfficeCategories, officeDependencies, setOfficeDependencies, signatories, setSignatories, departments, students, setStudents, requirements, setRequirements, showToast, showConfirm, logAction, currentUser, adminUsers, validators, setValidators } = useContext(AppContext);
  const [showAddOffice, setShowAddOffice] = useState(false);
  const [newOffice, setNewOffice] = useState('');
  const [newOfficeCategory, setNewOfficeCategory] = useState('School Clearance');
  const [showSigModal, setShowSigModal] = useState(false);
  const [editingSigId, setEditingSigId] = useState(null);
  const [sigFormData, setSigFormData] = useState({ email: '', password: '', office: '', secret_key: '', role: 'Staff', dept_code: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [editingOffice, setEditingOffice] = useState(null);
  const [editingCategory, setEditingCategory] = useState('School Clearance');
  const [editingOfficeName, setEditingOfficeName] = useState('');

  // ── Global auto-repair: fix ALL dept-scoped signatories with wrong office values ──
  // Dept. Dean → must have office = "Dean's Office"
  // Dept. Treasurer/Governor/Adviser → must have office = their role name
  useEffect(() => {
    const getCorrectOffice = (role) => {
      if (role === 'Dept. Dean') return 'Department Dean';
      if (role === 'Dept. Treasurer') return 'Department Treasurer';
      if (role === 'Dept. Governor') return 'Department Governor';
      if (role === 'Dept. Adviser') return 'Department Adviser';
      return null; // not a dept-scoped role
    };

    const fixAllDeptAccounts = async () => {
      const broken = signatories.filter(s => {
        const expected = getCorrectOffice(s.role);
        return expected !== null && s.office !== expected;
      });
      if (broken.length === 0) return;

      // Fix local state immediately
      setSignatories(prev =>
        prev.map(s => {
          const expected = getCorrectOffice(s.role);
          return expected !== null && s.office !== expected ? { ...s, office: expected } : s;
        })
      );

      // Fix in DB
      await Promise.all(
        broken.map(s =>
          supabase.from('signatories').update({ office: getCorrectOffice(s.role) }).eq('id', s.id)
        )
      );
    };
    fixAllDeptAccounts();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddOffice = async () => {
    const trimmed = newOffice.trim();
    if (trimmed) {
      const isDuplicate = offices.some(o => o.toLowerCase() === trimmed.toLowerCase());
      if (isDuplicate) {
        showToast(`The office '${trimmed}' already exists!`, 'error');
      } else {
        const rollbackOffices = [...offices];
        const rollbackCats = { ...officeCategories };
        const newOffices = [...offices, trimmed];
        const newCats = { ...officeCategories, [trimmed]: newOfficeCategory };
        
        // Optimistic UI Update
        setOffices(newOffices);
        setOfficeCategories(newCats);
        setShowAddOffice(false);
        setNewOffice('');

        try {
          // 1. Update app_settings
          const { error: settingsErr } = await supabase.from('app_settings').update({ offices: newOffices, office_categories: newCats }).eq('id', 1);
          if (settingsErr) throw settingsErr;
          
          // 2. IMPORTANT: Initialize this office for ALL students
          // This ensures signing and status calculation works for the new office immediately
          const studentsWithClearance = students.filter(s => s.office_clearances);
          if (studentsWithClearance.length > 0) {
            const batchSize = 50;
            for (let i = 0; i < studentsWithClearance.length; i += batchSize) {
              const batch = studentsWithClearance.slice(i, i + batchSize);
              const promises = batch.map(s => {
                const nextClearances = { ...(s.office_clearances || {}), [trimmed]: 'Pending' };
                return supabase.from('students').update({ office_clearances: nextClearances }).eq('id', s.id);
              });
              const results = await Promise.all(promises);
              const firstErr = results.find(r => r.error)?.error;
              if (firstErr) throw firstErr;
            }
            
            // Sync local state
            setStudents(prev => prev.map(s => ({
              ...s,
              office_clearances: { ...(s.office_clearances || {}), [trimmed]: 'Pending' }
            })));
          }
          
          showToast(`Office '${trimmed}' added and initialized for all students!`);
        } catch (err) {
          setOffices(rollbackOffices);
          setOfficeCategories(rollbackCats);
          showToast(`Failed to add office: ${err.message}`, "error");
        }
      }
    }
  };

  const handleDeleteOffice = async (officeName) => {
    if (await showConfirm(`Are you sure you want to delete the ${officeName} office? Signatories assigned here will become Unassigned.`)) {
      const rollbackOffices = [...offices];
      const rollbackCats = { ...officeCategories };
      const rollbackDeps = { ...(officeDependencies || {}) };
      const rollbackSigs = [...signatories];
      const rollbackVals = [...(validators || [])];

      const newOffices = offices.filter(o => o !== officeName);
      const newCats = { ...officeCategories };
      delete newCats[officeName];
      const newDeps = {};
      Object.entries(officeDependencies || {}).forEach(([k, deps]) => {
        if (k === officeName) return;
        const filtered = (deps || []).filter(d => d !== officeName);
        if (filtered.length > 0) newDeps[k] = filtered;
      });
      
      setOffices(newOffices);
      setOfficeCategories(newCats);
      setOfficeDependencies(newDeps);
      setSignatories(signatories.map(s => s.office === officeName ? { ...s, office: 'Unassigned' } : s));
      setValidators((validators || []).map(v => v.office === officeName ? { ...v, office: 'Unassigned' } : v));

      try {
        const { error: sigErr } = await supabase.from('signatories').update({ office: 'Unassigned' }).eq('office', officeName);
        if (sigErr) throw sigErr;
        const { error: valErr } = await supabase.from('validators').update({ office: 'Unassigned' }).eq('office', officeName);
        if (valErr) throw valErr;
        const { error: reqErr } = await supabase.from('requirements').delete().eq('office', officeName);
        if (reqErr) throw reqErr;
        const { error: setErr } = await supabase.from('app_settings').update({ offices: newOffices, office_categories: newCats, office_dependencies: newDeps }).eq('id', 1);
        if (setErr) throw setErr;
        
        // CLEANUP: Remove this office key from all students' records
        const studentsToCleanup = students.filter(s => s.office_clearances && s.office_clearances[officeName]);
        if (studentsToCleanup.length > 0) {
          const cleanupPromises = studentsToCleanup.map(s => {
            const nextClearances = { ...s.office_clearances };
            delete nextClearances[officeName];
            return supabase.from('students').update({ office_clearances: nextClearances }).eq('id', s.id);
          });
          const cleanupRes = await Promise.all(cleanupPromises);
          const firstErr = cleanupRes.find(r => r.error)?.error;
          if (firstErr) throw firstErr;
          setStudents(prev => prev.map(s => {
            if (s.office_clearances && s.office_clearances[officeName]) {
              const next = { ...s.office_clearances };
              delete next[officeName];
              return { ...s, office_clearances: next };
            }
            return s;
          }));
        }

        setRequirements(requirements.filter(r => r.office !== officeName));
        showToast(`Office '${officeName}' removed.`, "error");
      } catch (err) {
        setOffices(rollbackOffices);
        setOfficeCategories(rollbackCats);
        setOfficeDependencies(rollbackDeps);
        setSignatories(rollbackSigs);
        setValidators(rollbackVals);
        showToast(`Deletion failed: ${err.message}`, "error");
      }
    }
  };

  const handleSaveOfficeCategory = async (officeName) => {
    const newName = editingOfficeName.trim() || officeName;
    if (!newName) return showToast("Office name cannot be empty", "error");
    
    const nameChanged = newName !== officeName;
    if (nameChanged && offices.some(o => o !== officeName && o.toLowerCase() === newName.toLowerCase())) {
      return showToast(`An office named '${newName}' already exists!`, "error");
    }

    const rollbackOffices = [...offices];
    const rollbackCats = { ...officeCategories };
    const rollbackDeps = { ...(officeDependencies || {}) };
    const rollbackSigs = [...signatories];
    const rollbackVals = [...(validators || [])];

    // Rename in offices array if needed
    const newOffices = nameChanged ? offices.map(o => o === officeName ? newName : o) : offices;
    // Migrate category key if name changed
    const newCats = { ...officeCategories };
    if (nameChanged) {
      newCats[newName] = editingCategory;
      delete newCats[officeName];
    } else {
      newCats[officeName] = editingCategory;
    }

    const newDeps = {};
    Object.entries(officeDependencies || {}).forEach(([k, deps]) => {
      const nextKey = nameChanged && k === officeName ? newName : k;
      newDeps[nextKey] = (deps || []).map(d => (nameChanged && d === officeName ? newName : d));
    });
    
    setOffices(newOffices);
    setOfficeCategories(newCats);
    setOfficeDependencies(newDeps);

    try {
      const { error: setErr } = await supabase.from('app_settings').update({ offices: newOffices, office_categories: newCats, office_dependencies: newDeps }).eq('id', 1);
      if (setErr) throw setErr;
      
      // Also update any signatories/validators assigned to the old office name
      if (nameChanged) {
        const { error: sigErr } = await supabase.from('signatories').update({ office: newName }).eq('office', officeName);
        if (sigErr) throw sigErr;
        const { error: valErr } = await supabase.from('validators').update({ office: newName }).eq('office', officeName);
        if (valErr) throw valErr;
        const { error: reqErr } = await supabase.from('requirements').update({ office: newName }).eq('office', officeName);
        if (reqErr) throw reqErr;
        
        // CRITICAL: Migrate student clearance keys
        const studentsToUpdate = students.filter(s => s.office_clearances && s.office_clearances[officeName]);
        if (studentsToUpdate.length > 0) {
          const updates = studentsToUpdate.map(s => {
            const nextClearances = { ...s.office_clearances };
            nextClearances[newName] = nextClearances[officeName];
            delete nextClearances[officeName];
            return supabase.from('students').update({ office_clearances: nextClearances }).eq('id', s.id);
          });
          const updateRes = await Promise.all(updates);
          const firstErr = updateRes.find(r => r.error)?.error;
          if (firstErr) throw firstErr;
          
          setStudents(prev => prev.map(s => {
            if (s.office_clearances && s.office_clearances[officeName]) {
              const next = { ...s.office_clearances };
              next[newName] = next[officeName];
              delete next[officeName];
              return { ...s, office_clearances: next };
            }
            return s;
          }));
        }

        setSignatories(signatories.map(s => s.office === officeName ? { ...s, office: newName } : s));
        setValidators((validators || []).map(v => v.office === officeName ? { ...v, office: newName } : v));
        setRequirements(requirements.map(r => r.office === officeName ? { ...r, office: newName } : r));
      }
      showToast(`Office '${newName}' updated!`);
    } catch (err) {
      setOffices(rollbackOffices);
      setOfficeCategories(rollbackCats);
      setOfficeDependencies(rollbackDeps);
      setSignatories(rollbackSigs);
      setValidators(rollbackVals);
      showToast("Sync Error: " + err.message, "error");
    } finally {
      setEditingOffice(null);
    }
  };

  // Helper: given a role, return the correct/expected office value
  const getCorrectOfficeForRole = (role, fallbackOffice = '') => {
    if (role === 'Dept. Dean') return "Department Dean";
    if (role === 'Dept. Treasurer') return "Department Treasurer";
    if (role === 'Dept. Governor') return "Department Governor";
    if (role === 'Dept. Adviser') return "Department Adviser";
    return fallbackOffice; // Staff: keep whatever was selected
  };

  const handleOpenSigModal = (sig = null, defaultRole = 'Dept. Dean') => {
    setShowPassword(false);
    if (sig) {
      setEditingSigId(sig.id);
      // Always enforce the correct office for dept-scoped roles
      const resolvedOffice = getCorrectOfficeForRole(sig.role, sig.office || '');
      setSigFormData({ email: sig.email, password: '', office: resolvedOffice, secret_key: '', role: normalizeSignatoryRole(sig.role), dept_code: sig.dept_code || '' });
    } else {
      setEditingSigId(null);
      let defaultOffice = '';
      if (defaultRole === 'Dept. Dean') defaultOffice = "Department Dean";
      else if (defaultRole === 'Dept. Treasurer') defaultOffice = "Department Treasurer";
      else if (defaultRole === 'Dept. Governor') defaultOffice = "Department Governor";
      else if (defaultRole === 'Dept. Adviser') defaultOffice = "Department Adviser";
      setSigFormData({ email: '', password: '', office: defaultOffice, secret_key: '', role: defaultRole, dept_code: '' });
    }
    setShowSigModal(true);
  };

  const handleSaveSignatory = async () => {
    // Guard: Validators must be created via the Validators page, not here
    if (sigFormData.role === 'Validator') {
      return showToast('Validator accounts must be managed through the Validators page.', 'error');
    }
    // Enforce correct office for all dept-scoped roles before saving
    const resolvedOffice = getCorrectOfficeForRole(sigFormData.role, sigFormData.office);
    const isDeptRole = ['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sigFormData.role);
    const isDeptSpecific = ['Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sigFormData.role);
    const needsDept = isDeptRole;
    const isEdit = !!editingSigId;

    if (sigFormData.email && resolvedOffice && (isEdit || (sigFormData.password && sigFormData.secret_key))) {
      if (sigFormData.password && sigFormData.password.length < 8) {
        return showToast('Password must be at least 8 characters.', 'error');
      }
      if (needsDept && !sigFormData.dept_code) {
        return showToast(
          sigFormData.role === 'Dept. Dean'
            ? 'A Dept. Dean must be assigned to a Department.'
            : `The ${sigFormData.role} must be assigned to a specific Department.`,
          'error'
        );
      }

      const emailToCheck = sigFormData.email.toLowerCase();
      const isEmailTakenBySig = signatories.some(s => s.email.toLowerCase() === emailToCheck && s.id !== editingSigId);
      const isEmailTakenByAdmin = adminUsers.some(u => u.email.toLowerCase() === emailToCheck);
      const isEmailTakenByVal = validators.some(v => v.email.toLowerCase() === emailToCheck);
      const isEmailTakenByStudent = students.some(s => s.id.toLowerCase() === emailToCheck || (s.email && s.email.toLowerCase() === emailToCheck));
      
      if (isEmailTakenBySig || isEmailTakenByAdmin || isEmailTakenByVal || isEmailTakenByStudent) {
        return showToast(`The email '${sigFormData.email}' is already registered in the system!`, 'error');
      }

      // ─── Slot-uniqueness checks: only run for NEW accounts ───
      // When editing, the signatory already legitimately owns their slot,
      // so we must skip these checks to allow password/key/email edits.
      if (!isEdit) {
        const isOfficeTaken = signatoryHasSlot(signatories, {
          role: sigFormData.role,
          deptCode: sigFormData.dept_code,
          office: resolvedOffice,
          excludeId: editingSigId,
          isDeptSpecific,
        });
        if (isOfficeTaken) {
          return showToast(
            sigFormData.role === 'Dept. Dean'
              ? `The ${sigFormData.dept_code} department already has a Dean assigned!`
              : isDeptSpecific
              ? `There is already a ${sigFormData.role} assigned to ${sigFormData.dept_code}!`
              : `The '${resolvedOffice}' office already has an assigned ${sigFormData.role === 'Validator' ? 'Validator' : 'signatory'}!`,
            'error'
          );
        }
      }

      const dataToSave = { 
        email: sigFormData.email, 
        role: sigFormData.role, 
        office: resolvedOffice, 
        dept_code: needsDept ? sigFormData.dept_code : null 
      };
      if (sigFormData.password) dataToSave.password = bcrypt.hashSync(sigFormData.password, 10);
      if (sigFormData.secret_key) dataToSave.secret_key = bcrypt.hashSync(sigFormData.secret_key, 10);

      setShowSigModal(false);

      if (editingSigId) {
        const rollback = [...signatories];
        setSignatories(signatories.map(s => {
          if (s.id === editingSigId) {
            const next = { ...s, ...dataToSave };
            if (!dataToSave.password) next.password = s.password;
            if (!dataToSave.secret_key) next.secret_key = s.secret_key;
            return next;
          }
          return s;
        }));
        const { error } = await supabase.from('signatories').update(dataToSave).eq('id', editingSigId);
        if (error) {
          setSignatories(rollback);
          return showToast(`Failed to update DB: ${error.message}`, 'error');
        }
        showToast(`${dataToSave.role === 'Validator' ? 'Validator' : 'Signatory'} profile updated!`); 
        logAction(currentUser, 'Edited Signatory', `Updated ${dataToSave.role === 'Validator' ? 'Validator' : 'signatory'}: ${sigFormData.email}`);
      } else {
        const newId = crypto.randomUUID();
        const newSig = { id: newId, ...dataToSave };
        const rollback = [...signatories];
        setSignatories([...signatories, newSig]);
        const { error } = await supabase.from('signatories').insert([newSig]);
        if (error) {
          setSignatories(rollback);
          return showToast(`Failed to insert into DB: ${error.message}`, 'error');
        }
        showToast(`New ${dataToSave.role === 'Validator' ? 'Validator' : 'signatory'} account created!`); 
        logAction(currentUser, 'Added Signatory', `Created ${dataToSave.role === 'Validator' ? 'Validator' : 'signatory'} account: ${sigFormData.email}`);
      }
    } else {
      showToast("Please fill out all required fields.", "error");
    }
  };
  const handleDeleteSignatory = async (id) => {
    if (await showConfirm("Are you sure you want to remove this account? All requirements they posted and clearances they processed will be completely revoked.")) {
      // Declare rollbacks before try so they're accessible in catch
      let rollbackSigs = [...signatories];
      let rollbackReqs = [...requirements];
      let rollbackStudents = [...students];
      try {
        const sig = signatories.find(s => s.id === id);
        if (!sig) return;

        const isDeptSpecific = ['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sig.role) || ['Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sig.office);
        const sigDeptCodeRaw = (sig.dept_code || '').trim();
        const sigDeptCode = sigDeptCodeRaw.toLowerCase();
        const scopedClearanceKey = sigDeptCodeRaw && sig.office ? `${sigDeptCodeRaw} ${sig.office}` : null;

        setSignatories(signatories.filter(s => s.id !== id));
        setRequirements(requirements.filter(r => {
          if (sig.email && r.author === sig.email) return false;
          if (isDeptSpecific && sigDeptCode) {
            return !(r.office === sig.office && (r.dept_code || '').trim().toLowerCase() === sigDeptCode);
          }
          return r.office !== sig.office;
        }));

        const targetStudents = isDeptSpecific && sigDeptCode
          ? students.filter(s => resolveStudentDeptCode(s, departments).toLowerCase() === sigDeptCode)
          : students;

        const stripSigClearances = (clearancesObj) => {
          const next = { ...(clearancesObj || {}) };
          if (sig.office) delete next[sig.office];
          if (scopedClearanceKey) delete next[scopedClearanceKey];
          return next;
        };

        if (targetStudents.length > 0) {
          const targetIdSet = new Set(targetStudents.map(ts => ts.id));
          setStudents(students.map(s => (targetIdSet.has(s.id) ? { ...s, office_clearances: stripSigClearances(s.office_clearances) } : s)));
        }

        // Apply to DB after optimistic update
        if (isDeptSpecific && sigDeptCodeRaw) {
          const { error: reqOfficeErr } = await supabase
            .from('requirements')
            .delete()
            .eq('office', sig.office || '')
            .eq('dept_code', sigDeptCodeRaw);
          if (reqOfficeErr) throw reqOfficeErr;
        } else {
          const { error: reqOfficeErr } = await supabase.from('requirements').delete().eq('office', sig.office || '');
          if (reqOfficeErr) throw reqOfficeErr;
        }
        if (sig.email) {
          const { error: reqAuthorErr } = await supabase.from('requirements').delete().eq('author', sig.email);
          if (reqAuthorErr) throw reqAuthorErr;
        }

        if (targetStudents.length > 0) {
          const updates = targetStudents.map(s =>
            supabase.from('students').update({ office_clearances: stripSigClearances(s.office_clearances) }).eq('id', s.id)
          );
          const updateRes = await Promise.all(updates);
          const firstErr = updateRes.find(r => r.error)?.error;
          if (firstErr) throw firstErr;
        }

        const { error: delSigErr } = await supabase.from('signatories').delete().eq('id', id);
        if (delSigErr) throw delSigErr;
        
        showToast("Account deleted and all associated data revoked.", "error"); 
        logAction(currentUser, 'Deleted Signatory', `Removed account and wiped cascade data for: ${sig.email}`);
      } catch (err) {
        // Handle rollbacks if network error
        setSignatories(rollbackSigs);
        setRequirements(rollbackReqs);
        setStudents(rollbackStudents);
        console.error("Deletion crash:", err);
        showToast(`Deletion Error: ${err.message}`, "error");
      }
    }
  };

  const renderOfficeCard = (office) => (
    <div key={office} className="relative group rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition-all duration-200 p-3 flex flex-col gap-2">
      {editingOffice === office ? (
        <div className="space-y-2 animate-fade-in">
          <input
            type="text"
            value={editingOfficeName}
            onChange={e => setEditingOfficeName(e.target.value)}
            className="w-full p-1.5 text-xs border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C] font-bold"
            placeholder="Office name"
          />
          <select
            value={editingCategory}
            onChange={e => setEditingCategory(e.target.value)}
            className="w-full p-1.5 text-xs border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]"
          >
            <option value="School Clearance">School Clearance</option>
            <option value="SSG Clearance">SSG Clearance</option>
          </select>
          <div className="flex gap-1">
            <button onClick={() => handleSaveOfficeCategory(office)} className="flex-1 py-1 bg-[#092B9C] text-white text-xs font-bold rounded-lg hover:bg-blue-800 transition">Save</button>
            <button onClick={() => setEditingOffice(null)} className="flex-1 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-lg hover:bg-slate-300 transition">✕</button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2 min-w-0">
            <BuildingIcon className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-slate-800 dark:text-white text-sm leading-tight truncate" title={office}>{office}</p>
              <span className={`text-xs uppercase font-bold px-2 py-0.5 rounded-full mt-1 inline-block ${officeCategories[office] === 'SSG Clearance' ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' : 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'}`}>
                {officeCategories[office] || 'School'}
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">{signatories.filter(s => s.office === office).length} staff</p>
            </div>
          </div>
          <div className="flex items-center gap-1 mt-auto pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={() => { setEditingOffice(office); setEditingCategory(officeCategories[office] || 'School Clearance'); setEditingOfficeName(office); }}
              className="flex-1 flex items-center justify-center p-2 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition"
              title="Edit Category"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button
              onClick={() => handleDeleteOffice(office)}
              className="flex-1 flex items-center justify-center p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition"
              title="Delete Office"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            </button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-8 animate-fade-in">
      <div>
        <h2 className="text-3xl font-black text-slate-800 dark:text-white">Signatories &amp; Offices</h2>
        <p className="text-slate-500 dark:text-slate-400">Manage clearance offices and their assigned personnel</p>
      </div>

      {/* ── Clearance Offices Section ── */}
      <Card>
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-bold text-lg text-slate-800 dark:text-white">Clearance Offices</h3>
          <button onClick={() => setShowAddOffice(true)} className="bg-[#092B9C] text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-blue-800 transition shadow-sm">+ Add Office</button>
        </div>
        {offices.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-500 italic text-sm text-center py-8">No offices have been added yet. Click "Add Office" to get started.</p>
        ) : (
          <div className="space-y-10">
            {offices.filter(o => officeCategories[o] === 'SSG Clearance').length > 0 && (
              <div>
                <h4 className="flex items-center gap-2 font-black text-[10px] uppercase tracking-[0.2em] text-purple-600 dark:text-purple-400 mb-4 bg-purple-50 dark:bg-purple-900/20 w-fit px-3 py-1.5 rounded-lg border border-purple-100 dark:border-purple-800/50">
                   SSG Clearance Offices
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {offices.filter(o => officeCategories[o] === 'SSG Clearance').sort((a,b) => a.localeCompare(b)).map(renderOfficeCard)}
                </div>
              </div>
            )}
            
            {offices.filter(o => officeCategories[o] === 'School Clearance' || !officeCategories[o]).length > 0 && (
              <div>
                <h4 className="flex items-center gap-2 font-black text-[10px] uppercase tracking-[0.2em] text-[#092B9C] dark:text-blue-400 mb-4 bg-blue-50 dark:bg-blue-900/20 w-fit px-3 py-1.5 rounded-lg border border-blue-100 dark:border-blue-900/30">
                   School Clearance Offices
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {offices.filter(o => officeCategories[o] === 'School Clearance' || !officeCategories[o]).sort((a,b) => a.localeCompare(b)).map(renderOfficeCard)}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* ── Registered Accounts Section ── */}
      <Card>
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-bold text-lg text-slate-800 dark:text-white">Registered Accounts</h3>
          <button onClick={() => handleOpenSigModal()} className="bg-[#092B9C] text-white px-4 py-2 rounded-lg font-bold hover:bg-blue-800 transition shadow-sm">+ Add Account</button>
        </div>
        
        <div className="bg-blue-50 dark:bg-blue-900/20 border-l-4 border-blue-500 text-blue-800 dark:text-blue-300 p-4 rounded-r-xl text-sm mb-6 flex items-start gap-3">
          <ShieldIcon className="w-5 h-5 shrink-0 text-blue-500 mt-0.5" />
          <div>
            <p className="font-bold mb-1">Department Scoping Rules</p>
            <p className="opacity-90">Signatories assigned as a <strong>Dean</strong>, <strong>Dept. Treasurer</strong>, <strong>Dept. Governor</strong>, or <strong>Dept. Adviser</strong> are strictly bound to their respective departments. They will only process clearances for students enrolled in that specific department.</p>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {(() => {
            const groupedSignatories = signatories.reduce((acc, sig) => {
              let group = 'School Clearance';
              if (['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sig.role) || 
                  ['Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sig.office)) {
                if (sig.dept_code) {
                  group = `${sig.dept_code} Department`;
                }
              } else if (officeCategories[sig.office]) {
                group = officeCategories[sig.office];
              }
              if (!acc[group]) acc[group] = [];
              acc[group].push(sig);
              return acc;
            }, {});

            const sortedGroups = Object.keys(groupedSignatories).sort((a,b) => {
              if (a.includes('Department') && !b.includes('Department')) return -1;
              if (!a.includes('Department') && b.includes('Department')) return 1;
              return a.localeCompare(b);
            });

            if (sortedGroups.length === 0) {
              return <div className="text-center p-8 border dark:border-slate-700 rounded-lg text-slate-500 bg-slate-50 dark:bg-slate-800/30">No accounts registered yet.</div>;
            }

            return sortedGroups.map(group => (
              <div key={group} className="overflow-x-auto border dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/50 shadow-sm animate-fade-in">
                <div className="bg-slate-100 dark:bg-slate-900/80 p-4 border-b dark:border-slate-700 flex justify-between items-center">
                  <h3 className="font-black text-slate-800 dark:text-white uppercase tracking-widest text-xs flex items-center gap-2">
                    {group.includes('Department') ? <BuildingIcon className="w-4 h-4 text-violet-500" /> : <FileCheckIcon className="w-4 h-4 text-blue-500" />}
                    {group}
                  </h3>
                  <span className="bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-3 py-1 rounded-full text-[10px] font-bold">
                    {groupedSignatories[group].length} ACCOUNT{groupedSignatories[group].length !== 1 ? 'S' : ''}
                  </span>
                </div>
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 dark:bg-slate-900/40 border-b dark:border-slate-700 text-slate-600 dark:text-slate-400 text-[11px] uppercase tracking-wider">
                    <tr><th className="p-4 font-bold">Email</th><th className="p-4 font-bold">Role</th><th className="p-4 font-bold">Office</th><th className="p-4 font-bold">Secret Key</th><th className="p-4 font-bold text-center">Actions</th></tr>
                  </thead>
                  <tbody className="text-slate-700 dark:text-slate-300">
                    {groupedSignatories[group].map((sig, idx) => (
                      <tr key={idx} className="border-b last:border-0 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                        <td className="p-4 text-slate-700 dark:text-slate-200">{sig.email}</td>
                        <td className="p-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`py-1 px-2 rounded-md text-xs font-bold ${sig.role === 'Dept. Dean' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : sig.role === 'Validator' ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                              {normalizeSignatoryRole(sig.role)}
                            </span>
                            {['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sig.role) ? (
                              sig.dept_code ? (
                                <span className="bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400 px-2 py-0.5 rounded text-[10px] font-black">
                                  {sig.dept_code}
                                </span>
                              ) : null
                            ) : null}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className="bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 py-1 px-2 rounded-md text-xs font-bold">
                              {getScopedOfficeName(sig.office, sig.dept_code) || (['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sig.role) ? `${sig.dept_code || ''} Dean's Office` : 'Unassigned')}
                            </span>
                            <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                              {officeCategories[sig.office] || (['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sig.role) || sig.office === 'Department Dean' ? 'School Clearance' : 'Unassigned')}
                            </span>
                          </div>
                        </td>
                        <td className="p-4 font-mono text-xs text-slate-500">{sig.secret_key ? '••••••••' : '—'}</td>
                        <td className="p-4 text-center space-x-3">
                          <button onClick={() => handleOpenSigModal(sig)} className="text-[#092B9C] dark:text-blue-400 font-bold hover:underline">Edit</button>
                          <button onClick={() => handleDeleteSignatory(sig.id)} className="text-rose-500 font-bold hover:underline">Remove</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ));
          })()}
        </div>
      </Card>

      {showAddOffice && (
        <ModalPortal>
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.30)', transition: 'opacity 0.2s ease', overflowY: 'auto' }} className="flex items-start sm:items-center justify-center p-4 py-6 animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 rounded-[2rem] shadow-[0_30px_60px_rgba(0,0,0,0.12)] border border-slate-200/50 dark:border-slate-800/50 transform transition-opacity duration-200 ease-in-out">
            <h2 className="text-2xl font-black mb-2 text-slate-800 dark:text-white">Add New Office</h2>
            <p className="text-slate-600 dark:text-slate-300 mb-4">Create a new clearance office.</p>
            <div className="mb-4">
              <span className="text-xs font-bold text-slate-500 uppercase">Existing Offices</span>
              <div className="flex flex-wrap gap-2 mt-2 max-h-32 overflow-y-auto p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 shadow-inner">
                {offices.map(o => <span key={o} className="text-xs font-bold bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 px-2 py-1 rounded truncate max-w-[200px]" title={o}>{o}</span>)}
                {offices.length === 0 && <span className="text-xs italic text-slate-400">No offices currently exist.</span>}
              </div>
            </div>
            <input type="text" placeholder="e.g. Guidance Counselor" value={newOffice} onChange={e => setNewOffice(e.target.value)} className="w-full p-3 mb-4 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]" />
            <div className="mb-6">
              <label className="block text-xs font-bold text-slate-500 mb-1">Office Category</label>
              <select value={newOfficeCategory} onChange={e => setNewOfficeCategory(e.target.value)} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]">
                <option value="School Clearance">School Clearance</option>
                <option value="SSG Clearance">SSG Clearance</option>
              </select>
            </div>
            <div className="flex gap-4">
              <button onClick={() => setShowAddOffice(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition">Cancel</button>
              <button onClick={handleAddOffice} className="flex-1 py-3 bg-[#092B9C] text-white font-bold rounded-xl shadow-md hover:bg-blue-800 transition">Save Office</button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {showSigModal && (
        <ModalPortal>
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.30)', transition: 'opacity 0.2s ease', overflowY: 'auto' }} className="flex items-start sm:items-center justify-center p-4 py-6 animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 rounded-[2rem] shadow-[0_30px_60px_rgba(0,0,0,0.12)] border border-slate-200/50 dark:border-slate-800/50 transform transition-opacity duration-200 ease-in-out">
            <h2 className="text-2xl font-black mb-2 text-slate-800 dark:text-white">{editingSigId ? 'Edit Account' : (sigFormData.role === 'Validator' ? 'Add Validator Account' : 'Add Signatory Account')}</h2>
            <p className="text-slate-600 dark:text-slate-300 mb-6">{editingSigId ? 'Update signatory details.' : 'Create a new personnel account and assign to an office.'}</p>
            <div className="space-y-4 mb-6">
              <input type="email" placeholder="Email Address" value={sigFormData.email} onChange={e => setSigFormData({...sigFormData, email: e.target.value})} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]" />
              <div className="relative">
                <input type={showPassword ? "text" : "password"} placeholder="Password" value={sigFormData.password} onChange={e => setSigFormData({...sigFormData, password: e.target.value})} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C] pr-16" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-3.5 text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>

              {/* Role Selector */}
              <div>
                <label className="block text-xs font-black uppercase text-slate-500 mb-1.5">Role</label>
                <select value={sigFormData.role} onChange={e => {
                  const newRole = e.target.value;
                  setSigFormData(prev => {
                    let nextOffice = prev.office;
                    if (newRole === 'Dept. Dean') nextOffice = 'Department Dean';
                    else if (newRole === 'Dept. Treasurer') nextOffice = 'Department Treasurer';
                    else if (newRole === 'Dept. Governor') nextOffice = 'Department Governor';
                    else if (newRole === 'Dept. Adviser') nextOffice = 'Department Adviser';
                    return { ...prev, role: newRole, dept_code: '', office: nextOffice };
                  });
                }} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]">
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

              {/* Dept-scoped roles: office is auto-assigned, show read-only badge for all 4 */}
              {['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sigFormData.role) ? (
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex items-center gap-3">
                  <span className="text-xs font-black text-slate-400 uppercase tracking-wider">Office</span>
                  <span className="bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 px-3 py-1 rounded-lg text-sm font-bold flex items-center gap-1.5">
                    🔒 {getCorrectOfficeForRole(sigFormData.role, sigFormData.office)}
                    <span className="text-[10px] text-slate-400 font-normal">(auto-assigned)</span>
                  </span>
                </div>
              ) : (
                <select value={sigFormData.office} onChange={e => setSigFormData({...sigFormData, office: e.target.value})} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]">
                <option value="" disabled>Select Office</option>
                
                {/* School Clearance Group */}
                <optgroup label="School Clearance" className="font-black text-slate-800 dark:text-white bg-slate-100 dark:bg-slate-800">
                  {offices.filter(o => officeCategories[o] === 'School Clearance' || !officeCategories[o]).map(o => {
                    const assignedSigs = signatories.filter(s => s.office === o);
                    const isDeptRole = ['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sigFormData.role);
                    const isDepartmentalOffice = o.startsWith('Dept. ') || o.includes("Dean's Office");
                    const roleMismatch = (isGlobalSignatoryRole(sigFormData.role) && isDepartmentalOffice) || (isDeptRole && !isDepartmentalOffice);
                    const isTakenGlobally = !isDeptRole && assignedSigs.length > 0 && !assignedSigs.some(s => s.id === editingSigId);
                    const isDisabled = roleMismatch || isTakenGlobally;
                    
                    let statusTitle = '';
                    if (roleMismatch) statusTitle = isGlobalSignatoryRole(sigFormData.role) ? '(Dept-Scoped Only)' : '(Global Office Only)';
                    else if (isTakenGlobally) statusTitle = `(Assigned to ${assignedSigs[0].name || assignedSigs[0].email})`;

                    return (
                      <option key={o} value={o} disabled={isDisabled} className={isDisabled ? "italic text-slate-400" : "font-bold bg-white dark:bg-slate-900"}>
                        {o} {statusTitle}
                      </option>
                    );
                  })}
                </optgroup>

                {/* SSG Clearance Group */}
                <optgroup label="SSG Clearance" className="font-black text-slate-800 dark:text-white bg-slate-100 dark:bg-slate-800">
                  {offices.filter(o => officeCategories[o] === 'SSG Clearance').map(o => {
                    const assignedSigs = signatories.filter(s => s.office === o);
                    const isDeptRole = ['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sigFormData.role);
                    const isDepartmentalOffice = o.startsWith('Dept. ') || o.includes("Dean's Office");
                    const roleMismatch = (isGlobalSignatoryRole(sigFormData.role) && isDepartmentalOffice) || (isDeptRole && !isDepartmentalOffice);
                    const isTakenGlobally = !isDeptRole && assignedSigs.length > 0 && !assignedSigs.some(s => s.id === editingSigId);
                    const isDisabled = roleMismatch || isTakenGlobally;
                    
                    let statusTitle = '';
                    if (roleMismatch) statusTitle = isGlobalSignatoryRole(sigFormData.role) ? '(Dept-Scoped Only)' : '(Global Office Only)';
                    else if (isTakenGlobally) statusTitle = `(Assigned to ${assignedSigs[0].name || assignedSigs[0].email})`;

                    return (
                      <option key={o} value={o} disabled={isDisabled} className={isDisabled ? "italic text-slate-400" : "font-bold bg-white dark:bg-slate-900"}>
                        {o} {statusTitle}
                      </option>
                    );
                  })}
                </optgroup>
              </select>
              )}

              {/* Department — shown for ALL dept-scoped roles */}
              {(['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sigFormData.role)) && (
                <div className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-700 rounded-xl p-4 space-y-2 animate-fade-in">
                  <label className="block text-sm font-black text-emerald-700 dark:text-emerald-400">Assign to Department <span className="text-rose-500">*</span></label>
                  <p className="text-xs text-emerald-600 dark:text-emerald-500">
                    Signatories and validators can share the same department. Only one signatory account per role per department is allowed.
                  </p>
                  <select value={sigFormData.dept_code} onChange={e => setSigFormData({...sigFormData, dept_code: e.target.value})} className="w-full p-3 border border-emerald-300 dark:border-emerald-600 rounded-xl bg-white dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500">
                    <option value="" disabled>Select Department</option>
                    {departments.map(d => {
                      const signatoryTaken = signatories.some(s =>
                        s.id !== editingSigId &&
                        s.role === sigFormData.role &&
                        normDeptCode(s.dept_code) === normDeptCode(d.code)
                      );
                      const validatorAssigned = validators.some(v =>
                        v.role === sigFormData.role &&
                        normDeptCode(v.dept_code) === normDeptCode(d.code)
                      );
                      let suffix = '';
                      if (signatoryTaken) suffix = ' — Signatory already assigned';
                      else if (validatorAssigned) suffix = ' — Validator also assigned';
                      return (
                        <option key={d.id} value={d.code} disabled={signatoryTaken} className={signatoryTaken ? 'text-slate-400 italic' : ''}>
                          {d.name} ({d.code}){suffix}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
              <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-700 rounded-xl p-4 space-y-2">
                <label className="block text-sm font-black text-amber-700 dark:text-amber-400 flex items-center gap-2">
                  <KeyIcon className="w-4 h-4"/> Secret Key <span className="text-rose-500">*</span>
                </label>
                <p className="text-xs text-amber-600 dark:text-amber-500">This key will be required every time the signatory approves a student's clearance.</p>
                <input type="text" placeholder="e.g. SIGN-2024-LIB" value={sigFormData.secret_key} onChange={e => setSigFormData({...sigFormData, secret_key: e.target.value})} className="w-full p-3 border border-amber-300 dark:border-amber-600 rounded-xl bg-white dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono tracking-widest" />
              </div>
            </div>
            <div className="flex gap-4">
              <button onClick={() => setShowSigModal(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition">Cancel</button>
              <button onClick={handleSaveSignatory} className="flex-1 py-3 bg-[#092B9C] text-white font-bold rounded-xl shadow-md hover:bg-blue-800 transition">{editingSigId ? 'Save Changes' : 'Create Account'}</button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default SignatoriesPage;
