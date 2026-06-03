import React, { useState, useContext, useMemo, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { CheckCircleIcon, XCircleIcon, AlertTriangleIcon, KeyIcon, LockIcon, EyeIcon, EyeOffIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { Modal, ModalPortal } from '../../components/Navigation';
import { TablePagination } from '../../components/TablePagination';
import { paginateList } from '../../utils/seedTestStudents';
import { resolveStudentDeptCode, getDeptFilterToggleNext } from '../../utils/helpers';

const ValidatorStudentsPage = () => {
  const { students, setStudents, currentUser, showToast, showConfirm, logAction, courses, departments, yearLevels, signingEnabled, validators } = useContext(AppContext);
  const [search, setSearch] = useState('');
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [activeStatusFilters, setActiveStatusFilters] = useState([]);
  const [activeCourseFilters, setActiveCourseFilters] = useState([]);
  const [activeYearFilters, setActiveYearFilters] = useState([]);
  const [activeDeptFilters, setActiveDeptFilters] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;



  const toggleFilter = (setFn, currentArr, val) => {
    if (currentArr.includes(val)) setFn(currentArr.filter(i => i !== val));
    else setFn([...currentArr, val]);
  };

  const toggleDeptFilter = (deptCode) => {
    const next = getDeptFilterToggleNext(deptCode, departments, activeDeptFilters, activeCourseFilters);
    setActiveDeptFilters(next.activeDeptFilters);
    setActiveCourseFilters(next.activeCourseFilters);
  };

  // Normalize office names to handle legacy formats (e.g., "Department Treasurer" vs "Dept. Treasurer")
  const normalizeOfficeName = (office) => {
    if (!office) return '';
    const normalized = office
      .replace(/^Department /, 'Dept. ')
      .replace(/^Dept\.? /, 'Dept. ')
      .trim();
    return normalized;
  };

  // The session (localStorage) may have a stale/old office name.
  // Always look up the live record from the validators array (which reflects the patched DB).
  const rawSessionOffice = currentUser?.office || '';
  const liveValidatorRecord = validators?.find(v => v.id === currentUser?.id);
  const office = liveValidatorRecord?.office || rawSessionOffice;   // canonical DB name — used for RPC calls
  const legacyOffice = normalizeOfficeName(rawSessionOffice);        // old "Dept. X" form — for reading old approval records

  // Dept-scoping: a validator is dept-scoped if and only if they have a dept_code assigned.
  // We do NOT rely on role names to determine dept-scoping — dept_code is the authoritative field.
  const actualDeptCode = (currentUser?.dept_code || '').trim();
  const isDeptSpecific = !!actualDeptCode;
  const userDeptCode = actualDeptCode.toLowerCase(); // lowercase for case-insensitive comparison

  // Keep these for optional fallback matching (when departments table is populated)
  const targetDept = departments.find(d => (d.code || '').toLowerCase() === userDeptCode);
  const userDeptName = (targetDept?.name || '').trim().toLowerCase();
  const assignedCourses = targetDept?.assignedCourses || [];

  // Filter students visible to this validator.
  // Primary match: s.dept stores the department CODE (e.g. "CSD") — compare directly with userDeptCode.
  // s.department is ignored: it contains the string "undefined" due to a legacy data bug.
  const visibleStudents = isDeptSpecific
    ? students.filter(s => {
        const studentDept = (s.dept || '').trim().toLowerCase();
        // Primary: direct dept code match
        if (studentDept === userDeptCode) return true;
        // Fallback: full dept name match (only useful when departments table is populated)
        if (userDeptName && studentDept === userDeptName) return true;
        // Fallback: assigned courses match (only useful when department_courses table is populated)
        if (assignedCourses.length > 0 && assignedCourses.includes(s.course)) return true;
        return false;
      })
    : students;

  const getValidationStatus = (s) => {
    // Check canonical name, then old session name, then old normalized name — for full backward compat
    return s.requirement_approvals?.[office] ||
           s.requirement_approvals?.[rawSessionOffice] ||
           s.requirement_approvals?.[legacyOffice] ||
           'Pending';
  };

  const filtered = useMemo(() => {
    return visibleStudents.filter(s => {
      const valStatus = getValidationStatus(s);
      const matchSearch = (s.name?.toLowerCase() || '').includes(search.toLowerCase()) || (s.id?.toLowerCase() || '').includes(search.toLowerCase());
      const matchStatus = activeStatusFilters.length === 0 || activeStatusFilters.includes(valStatus);
      const matchCourse = activeCourseFilters.length === 0 || activeCourseFilters.includes(s.course);
      const matchYear = activeYearFilters.length === 0 || activeYearFilters.includes(s.yearLevel);
      const resolvedDept = resolveStudentDeptCode(s, departments);
      const matchDept = activeDeptFilters.length === 0 || activeDeptFilters.includes(resolvedDept);
      return matchSearch && matchStatus && matchCourse && matchYear && matchDept;
    }).sort((a, b) => (a.lastname || '').localeCompare(b.lastname || ''));
  }, [visibleStudents, search, activeStatusFilters, activeCourseFilters, activeYearFilters, activeDeptFilters, office, departments]);

  const pagination = useMemo(
    () => paginateList(filtered, currentPage, itemsPerPage),
    [filtered, currentPage, itemsPerPage]
  );
  const paginatedStudents = pagination.items;

  useEffect(() => {
    setCurrentPage(1);
  }, [search, activeStatusFilters, activeCourseFilters, activeYearFilters, activeDeptFilters]);

  useEffect(() => {
    if (currentPage > pagination.totalPages) setCurrentPage(pagination.totalPages);
  }, [currentPage, pagination.totalPages]);

  const toggleSelection = (id) => {
    if (selectedStudents.includes(id)) {
      setSelectedStudents(selectedStudents.filter(sid => sid !== id));
    } else {
      if (selectedStudents.length >= 20) {
        showToast("Maximum of 20 students can be selected for bulk actions.", "error");
        return;
      }
      setSelectedStudents([...selectedStudents, id]);
    }
  };

  const toggleSelectAll = () => {
    if (selectedStudents.length === filtered.length || selectedStudents.length === 20) {
      setSelectedStudents([]);
    } else {
      const remainingSlots = 20 - selectedStudents.length;
      const toAdd = filtered
        .filter(s => !selectedStudents.includes(s.id))
        .slice(0, remainingSlots)
        .map(s => s.id);
      setSelectedStudents([...selectedStudents, ...toAdd]);
    }
  };

  const [keyModalState, setKeyModalState] = useState(null);
  const [keyInput, setKeyInput] = useState('');
  const [showSecretKey, setShowSecretKey] = useState(false);

  const requestSecretKey = (student) => {
    return new Promise((resolve) => {
      setKeyInput('');
      setShowSecretKey(false);
      setKeyModalState({ student, resolve });
    });
  };

  const handleKeySubmit = () => {
    const localModalState = keyModalState;
    setKeyModalState(null);
    setShowSecretKey(false);
    localModalState?.resolve(keyInput);
  };

  const validateStudent = async (student, action) => {
    const enteredKey = await requestSecretKey(student);
    if (!enteredKey) return;

    const newStatus = action === 'approve' ? 'Approved' : 'Pending';

    // Use RPC for authorization and update
    const { data, error } = await supabase.rpc('verify_and_validate_single_requirement', {
      p_validator_email: currentUser?.email,
      p_validator_id: currentUser?.id,
      p_student_id: student.id,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: newStatus
    });

    if (error) {
      showToast(error.message || 'Authorization failed', 'error');
    } else if (data?.success) {
      setStudents(prev => prev.map(s => {
        if (s.id === student.id) {
          const updated = { ...s };
          if (!updated.requirement_approvals) updated.requirement_approvals = {};
          updated.requirement_approvals[office] = newStatus;
          return updated;
        }
        return s;
      }));
      showToast(`${student.name} — Requirements ${newStatus}!`);
      const actionLabel = newStatus === 'Approved' ? 'Approved Requirements' : 'Revoked Requirement Approval';
      if (logAction) logAction(currentUser, actionLabel, `Student: ${student.name} (${student.id}) — Office: ${office} → ${newStatus}`);
    } else {
      showToast(data?.message || 'Failed to update requirement', 'error');
    }
  };

  const handleBulkAction = async (actionType) => {
    const enteredKey = await requestSecretKey({ name: `${selectedStudents.length} selected student(s)` });
    if (!enteredKey) return;

    const actionName = actionType === 'Approved' ? 'approve requirements for' : 'revoke requirement approval for';
    if (!await showConfirm(`Are you sure you want to ${actionName} ${selectedStudents.length} selected students at once?`)) return;

    // Use RPC for authorization and bulk update
    const { data, error } = await supabase.rpc('verify_and_validate_bulk_requirements', {
      p_validator_email: currentUser?.email,
      p_validator_id: currentUser?.id,
      p_student_ids: selectedStudents,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: actionType
    });

    if (error) {
      showToast(error.message || 'Authorization failed', 'error');
    } else if (data?.success) {
      setStudents(prev => prev.map(s => {
        if (!selectedStudents.includes(s.id)) return s;
        const updated = { ...s };
        if (!updated.requirement_approvals) updated.requirement_approvals = {};
        updated.requirement_approvals[office] = actionType;
        return updated;
      }));
      showToast(`Successfully ${actionType === 'Approved' ? 'approved' : 'revoked'} requirements for ${selectedStudents.length} students!`);
      const bulkActionLabel = actionType === 'Approved' ? 'Bulk Approved Requirements' : 'Bulk Revoked Requirement Approval';
      if (logAction) logAction(currentUser, bulkActionLabel, `Office: ${office} | ${selectedStudents.length} students updated`);
      setSelectedStudents([]);
    } else {
      showToast(data?.message || 'Failed to update students', 'error');
    }
  };

  const handleApproveAll = async () => {
    if (filtered.length === 0) return showToast('No students to approve.', 'error');
    const enteredKey = await requestSecretKey({ name: `all ${filtered.length} displayed student(s)` });
    if (!enteredKey) return;
    if (!await showConfirm(`Approve requirements for ALL ${filtered.length} displayed students at ${office}? This cannot be undone easily.`)) return;

    const toUpdateIds = filtered.filter(s => {
      const status = s.requirement_approvals?.[office] || s.requirement_approvals?.[rawSessionOffice] || s.requirement_approvals?.[legacyOffice] || 'Pending';
      return status !== 'Approved';
    }).map(s => s.id);
    
    if (toUpdateIds.length === 0) return showToast('All displayed students are already approved!', 'error');

    // Use RPC for authorization and bulk update
    const { data, error } = await supabase.rpc('verify_and_validate_bulk_requirements', {
      p_validator_email: currentUser?.email,
      p_validator_id: currentUser?.id,
      p_student_ids: toUpdateIds,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: 'Approved'
    });

    if (error) {
      showToast(error.message || 'Authorization failed', 'error');
    } else if (data?.success) {
      setStudents(prev => prev.map(s => {
        if (!toUpdateIds.includes(s.id)) return s;
        const updated = { ...s };
        if (!updated.requirement_approvals) updated.requirement_approvals = {};
        updated.requirement_approvals[office] = 'Approved';
        return updated;
      }));
      showToast(`Approved requirements for ${toUpdateIds.length} students!`);
      if (logAction) logAction(currentUser, 'Bulk Approved All Requirements', `Office: ${office} | Approved ${toUpdateIds.length} students`);
    } else {
      showToast(data?.message || 'Failed to approve students', 'error');
    }
  };

  const handleRevokeAll = async () => {
    if (filtered.length === 0) return showToast('No students to revoke.', 'error');
    const enteredKey = await requestSecretKey({ name: `all ${filtered.length} displayed student(s)` });
    if (!enteredKey) return;
    if (!await showConfirm(`Remove requirement approval for ALL ${filtered.length} displayed students at ${office}? This is a major action.`, 'Confirm Revoke All', true)) return;

    const toUpdateIds = filtered.filter(s => {
      const status = s.requirement_approvals?.[office] || s.requirement_approvals?.[rawSessionOffice] || s.requirement_approvals?.[legacyOffice] || 'Pending';
      return status === 'Approved';
    }).map(s => s.id);
    
    if (toUpdateIds.length === 0) return showToast('No approved students in the current view to revoke.', 'error');

    // Use RPC for authorization and bulk update
    const { data, error } = await supabase.rpc('verify_and_validate_bulk_requirements', {
      p_validator_email: currentUser?.email,
      p_validator_id: currentUser?.id,
      p_student_ids: toUpdateIds,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: 'Pending'
    });

    if (error) {
      showToast(error.message || 'Authorization failed', 'error');
    } else if (data?.success) {
      setStudents(prev => prev.map(s => {
        if (!toUpdateIds.includes(s.id)) return s;
        const updated = { ...s };
        if (!updated.requirement_approvals) updated.requirement_approvals = {};
        updated.requirement_approvals[office] = 'Pending';
        return updated;
      }));
      showToast(`Revoked requirement approval for ${toUpdateIds.length} students.`, 'error');
      if (logAction) logAction(currentUser, 'Bulk Revoked All Requirements', `Office: ${office} | Revoked ${toUpdateIds.length} students`);
    } else {
      showToast(data?.message || 'Failed to revoke students', 'error');
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4 mb-6">
        <div>
          <h2 className="text-3xl font-black text-slate-800 dark:text-white">Requirement Validation</h2>
          <p className="text-slate-500 dark:text-slate-400">Approve or reject student requirements strictly for {office}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {signingEnabled && (
            <>
              <button onClick={handleApproveAll} className="bg-[#092B9C] text-white px-4 py-2 rounded-lg font-bold hover:bg-blue-800 transition shadow-md flex items-center gap-2 text-sm">
                <CheckCircleIcon className="w-4 h-4" /> Approve All
              </button>
              <button onClick={handleRevokeAll} className="bg-rose-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-rose-700 transition shadow-md flex items-center gap-2 text-sm">
                <XCircleIcon className="w-4 h-4" /> Revoke All
              </button>
            </>
          )}
        </div>
      </div>

      {!signingEnabled && (
        <div className="bg-amber-100 dark:bg-amber-900/30 border-l-4 border-amber-500 text-amber-800 dark:text-amber-400 p-5 rounded-r-2xl shadow-sm text-sm font-bold flex flex-col sm:flex-row items-start sm:items-center gap-4 animate-fade-in my-6">
          <AlertTriangleIcon className="w-8 h-8 shrink-0 animate-pulse" />
          <div className="flex flex-col">
            <span className="text-base uppercase tracking-widest font-black leading-none mb-1 text-amber-900 dark:text-amber-300">ATTENTION: Validation Restricted</span>
            <span className="opacity-90 font-medium">The Admin has temporarily deactivated clearance signing. You cannot approve or modify student records at this time.</span>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-5">
        <input type="text" placeholder="Search records by Student ID or Name..." value={search} onChange={(e) => setSearch(e.target.value)} className="p-3 border border-slate-300 dark:border-slate-600 rounded-xl text-sm w-full bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C] shadow-sm transition" />

        <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border dark:border-slate-700/50 space-y-3 mb-4">
          <div className="flex flex-wrap gap-x-6 gap-y-3 items-start">
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Status</span>
              <div className="flex gap-1.5">
                {['Pending', 'Approved'].map(f => (
                  <button key={f} onClick={() => toggleFilter(setActiveStatusFilters, activeStatusFilters, f)}
                    className={`px-2.5 py-1 rounded-md text-xs font-black uppercase tracking-wide transition-all border-2 ${activeStatusFilters.includes(f) ? (f === 'Approved' ? 'bg-emerald-500 text-white border-emerald-600' : 'bg-amber-500 text-white border-amber-600') : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`}>
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Year Level</span>
              <div className="flex flex-wrap gap-1.5">
                {yearLevels.map(y => (
                  <button key={y} onClick={() => toggleFilter(setActiveYearFilters, activeYearFilters, y)}
                    className={`px-2.5 py-1 rounded-md text-xs font-black transition-all border-2 ${activeYearFilters.includes(y) ? 'bg-[#092B9C] text-white border-blue-800' : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`}>
                    {y}
                  </button>
                ))}
                {yearLevels.length === 0 && <span className="text-xs italic text-slate-400">None.</span>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Academic Course</span>
              <div className="grid grid-cols-3 gap-1">
                {(isDeptSpecific && userDeptCode
                    ? courses.filter(c => assignedCourses.includes(c.code))
                    : courses).map(c => (
                  <button key={c.id} onClick={() => toggleFilter(setActiveCourseFilters, activeCourseFilters, c.code)}
                    className={`px-1.5 py-1 rounded-md text-[11px] font-black transition-all border-2 truncate ${activeCourseFilters.includes(c.code) ? 'bg-[#092B9C] text-white border-blue-800' : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`} title={c.name}>
                    {c.code}
                  </button>
                ))}
                {courses.length === 0 && <span className="text-xs italic text-slate-400 col-span-3">No courses registered.</span>}
              </div>
            </div>
            {!isDeptSpecific && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Department</span>
                <div className="grid grid-cols-3 gap-1">
                  {departments.map(d => (
                    <button key={d.id} onClick={() => toggleDeptFilter(d.code)}
                      className={`px-1.5 py-1 rounded-md text-[11px] font-black transition-all border-2 truncate ${activeDeptFilters.includes(d.code) ? 'bg-violet-600 text-white border-violet-700' : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`} title={d.name}>
                      {d.code}
                    </button>
                  ))}
                  {departments.length === 0 && <span className="text-xs italic text-slate-400 col-span-3">No departments registered.</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedStudents.length > 0 && (
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 rounded-xl shadow-sm animate-fade-in mb-4 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex bg-[#092B9C]/10 text-[#092B9C] dark:bg-blue-900/30 dark:text-blue-400 px-5 py-2.5 rounded-full font-black text-sm items-center gap-3">
            <span className="flex h-3 w-3 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#092B9C]/50 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-[#092B9C]"></span></span>
            {selectedStudents.length} / 20 SELECTED
          </div>
          <div className="flex flex-wrap gap-3 w-full md:w-auto">
            <button onClick={() => setSelectedStudents([])} className="flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600 transition">Clear All</button>
            {signingEnabled ? (
              <>
                <button onClick={() => handleBulkAction('Approved')} className="flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold bg-emerald-500 text-white shadow-md hover:bg-emerald-600 transition flex items-center justify-center gap-2"><CheckCircleIcon className="w-5 h-5"/> Approve All Selected</button>
                <button onClick={() => handleBulkAction('Pending')} className="flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold bg-rose-500 text-white shadow-md hover:bg-rose-600 transition flex items-center justify-center gap-2"><XCircleIcon className="w-5 h-5"/> Remove All Approvals</button>
              </>
            ) : (
              <button disabled className="flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed flex items-center justify-center gap-2 shadow-inner"><XCircleIcon className="w-5 h-5"/> Multi-Action Disabled</button>
            )}
          </div>
        </div>
      )}

      <Card>
        <div className="overflow-x-auto border dark:border-slate-700 rounded-lg">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-100 dark:bg-slate-900/80 border-b dark:border-slate-700">
              <tr>
                <th className="p-4 w-12">
                  <input type="checkbox" checked={filtered.length > 0 && selectedStudents.length === Math.min(filtered.length, 20)} onChange={toggleSelectAll} className="w-5 h-5 rounded-lg border-slate-300 text-[#092B9C] focus:ring-[#092B9C] bg-slate-50 dark:bg-slate-700 cursor-pointer" />
                </th>
                <th className="p-4 font-black text-slate-600 dark:text-slate-300">Student ID</th>
                <th className="p-4 font-black text-slate-600 dark:text-slate-300">Full Name</th>
                <th className="p-4 font-black text-slate-600 dark:text-slate-300">Course</th>
                <th className="p-4 font-black text-slate-600 dark:text-slate-300">Department</th>
                <th className="p-4 font-black text-slate-600 dark:text-slate-300">Year</th>
                <th className="p-4 font-black text-slate-600 dark:text-slate-300">Requirement Status</th>
                <th className="p-4 font-black text-slate-600 dark:text-slate-300 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {paginatedStudents.map(s => {
                const valStatus = getValidationStatus(s);
                const isSelected = selectedStudents.includes(s.id);
                return (
                  <tr key={s.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}>
                    <td className="p-4">
                      <input type="checkbox" checked={isSelected} onChange={() => toggleSelection(s.id)} className="w-5 h-5 rounded-lg border-slate-300 text-[#092B9C] focus:ring-[#092B9C] bg-slate-50 dark:bg-slate-700 cursor-pointer" />
                    </td>
                    <td className="p-4 font-bold text-slate-700 dark:text-slate-200">{s.id}</td>
                    <td className="p-4 font-bold text-slate-800 dark:text-white">{s.name || `${s.firstname || ''} ${s.lastname || ''}`.trim() || '—'}</td>
                    <td className="p-4 text-slate-600 dark:text-slate-400">{s.course || '—'}</td>
                    <td className="p-4 text-slate-600 dark:text-slate-400">{resolveStudentDeptCode(s, departments) || '—'}</td>
                    <td className="p-4 text-slate-600 dark:text-slate-400">{s.yearLevel || '—'}</td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide ${valStatus === 'Approved' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50'}`}>
                        {valStatus === 'Approved' ? <CheckCircleIcon className="w-4 h-4"/> : <XCircleIcon className="w-4 h-4"/>}
                        {valStatus}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-center gap-1.5">
                        {signingEnabled ? (
                          <>
                            <button
                              onClick={() => validateStudent(s, 'approve')}
                              disabled={valStatus === 'Approved'}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                                valStatus === 'Approved'
                                  ? 'opacity-30 cursor-not-allowed bg-emerald-500/5 text-emerald-600 border-emerald-500/10'
                                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/25'
                              }`}
                            >
                              <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
                              Approve
                            </button>
                            <button
                              onClick={() => validateStudent(s, 'revoke')}
                              disabled={valStatus !== 'Approved'}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                                valStatus !== 'Approved'
                                  ? 'opacity-30 cursor-not-allowed bg-rose-500/5 text-rose-600 border-rose-500/10'
                                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 hover:bg-rose-500/20 dark:hover:bg-rose-500/25'
                              }`}
                            >
                              <XCircleIcon className="w-3.5 h-3.5 shrink-0" />
                              Revoke
                            </button>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 border border-slate-200 dark:border-slate-700">
                            <LockIcon className="w-3.5 h-3.5 shrink-0" />
                            Disabled
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paginatedStudents.length === 0 && (
                <tr><td colSpan="8" className="p-12 text-center text-slate-500 dark:text-slate-400 font-bold italic">No students found in your scope.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          onPageChange={setCurrentPage}
        />
      </Card>

      {/* Secret Key Modal */}
      {keyModalState && (
        <ModalPortal>
          <div
            className="flex items-center justify-center p-4 animate-fade-in bg-black/30 dark:bg-black/60 backdrop-blur-sm"
            style={{ position: 'fixed', inset: 0, zIndex: 9999 }}
          >
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-[0_32px_80px_rgba(0,0,0,0.28)] border border-slate-200/60 dark:border-slate-700/60 overflow-hidden">
              <div className="bg-blue-600 px-6 pt-6 pb-5">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0 shadow-lg">
                    <KeyIcon className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-white tracking-tight">Confirm Validation</h2>
                    <p className="text-blue-100/90 text-sm font-medium mt-0.5">Enter your secret key to continue</p>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-5">
                <div className="rounded-2xl border border-blue-200/70 dark:border-blue-800/40 bg-gradient-to-br from-blue-50 via-white to-blue-50 dark:from-blue-950/30 dark:via-slate-900 dark:to-blue-950/20 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-none">
                  <p className="text-xs font-black uppercase tracking-widest text-blue-700/80 dark:text-blue-400 mb-3">
                    Validation Target
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 flex items-center justify-center font-black text-sm shrink-0 border border-blue-200/80 dark:border-blue-700/50 shadow-sm">
                      {(keyModalState.student?.firstname?.[0] || keyModalState.student?.name?.[0] || '?')}
                      {(keyModalState.student?.lastname?.[0] || '')}
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-base text-slate-800 dark:text-white truncate">
                        {keyModalState.student?.name || `${keyModalState.student?.firstname || ''} ${keyModalState.student?.lastname || ''}`.trim() || 'Student'}
                      </p>
                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                        Enter your secret key to proceed with this student.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2">
                    Secret Key
                  </label>
                  <div className="relative">
                    <input
                      type={showSecretKey ? "text" : "password"}
                      value={keyInput}
                      onChange={e => setKeyInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleKeySubmit()}
                      className="w-full p-4 pr-16 border-2 border-slate-200 dark:border-slate-700 focus:border-blue-500 dark:focus:border-blue-400 rounded-2xl bg-slate-50 dark:bg-slate-800 dark:text-white font-mono font-bold text-lg outline-none transition shadow-inner focus:ring-4 focus:ring-blue-500/15"
                      placeholder="Enter your secret key..."
                      autoFocus
                    />
                    <button 
                      type="button" 
                      onMouseDown={() => setShowSecretKey(true)}
                      onMouseUp={() => setShowSecretKey(false)}
                      onMouseLeave={() => setShowSecretKey(false)}
                      onTouchStart={(e) => { e.preventDefault(); setShowSecretKey(true); }}
                      onTouchEnd={() => setShowSecretKey(false)}
                      onContextMenu={(e) => e.preventDefault()}
                      className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 select-none cursor-pointer"
                    >
                      {showSecretKey ? <EyeOffIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div className="flex gap-3 pt-1">
                  <button
                    onClick={() => { setKeyModalState(null); keyModalState?.resolve(null); setShowSecretKey(false); }}
                    className="flex-1 py-3 text-slate-700 dark:text-white font-bold border border-slate-200 dark:border-slate-600 rounded-2xl bg-white dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors duration-150"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleKeySubmit}
                    className="flex-1 py-3 text-white font-bold rounded-2xl shadow-lg shadow-blue-900/20 transition bg-blue-600 hover:bg-blue-700"
                  >
                    Confirm
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default ValidatorStudentsPage;
