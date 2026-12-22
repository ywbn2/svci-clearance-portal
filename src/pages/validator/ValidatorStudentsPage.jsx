import React, { useState, useContext, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import { CheckCircleIcon, XCircleIcon, AlertTriangleIcon, LockIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card, SecretKeyModal } from '../../components/Navigation';
import { TablePagination, SortableTh, tableTextCollator } from '../../components/TablePagination';
import { resolveStudentDeptCode, getDeptFilterToggleNext, paginateList, isStudentInDepartmentScope, isFirstYearStudent, isOfficeClearedForStudent } from '../../utils/helpers';

const ValidatorStudentsPage = () => {
  const { students, setStudents, currentUser, showToast, showConfirm, logAction, courses, departments, yearLevels, signingEnabled, validators } = useContext(AppContext);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [activeStatusFilters, setActiveStatusFilters] = useState([]);
  const [activeCourseFilters, setActiveCourseFilters] = useState([]);
  const [activeYearFilters, setActiveYearFilters] = useState([]);
  const [activeDeptFilters, setActiveDeptFilters] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'ascending' });
  const itemsPerPage = 15;

  const toggleSort = (key) => {
    setSortConfig(prev =>
      prev.key === key
        ? { key, direction: prev.direction === 'ascending' ? 'descending' : 'ascending' }
        : { key, direction: 'ascending' }
    );
  };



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
  // Uses resolveStudentDeptCode (course-first, then s.dept fallback) so all roles agree.
  const actualDeptCode = (currentUser?.dept_code || '').trim();
  const isDeptSpecific = !!actualDeptCode;
  const userDeptCode = actualDeptCode.toLowerCase();
  const targetDept = departments.find(d => (d.code || '').toLowerCase() === userDeptCode);
  const assignedCourses = targetDept?.assignedCourses || [];

  let visibleStudents = isDeptSpecific
    ? students.filter(s => isStudentInDepartmentScope(s, actualDeptCode, departments))
    : students;

  if (office === 'ROTC/CWTS') {
    visibleStudents = visibleStudents.filter(s => isFirstYearStudent(s.yearLevel || s.year_level));
  }

  const effectiveClearanceKey = actualDeptCode ? `${actualDeptCode} ${office}` : office;

  // Safely sync post-RPC cleanup (clear _overridden flag and revert signatory clearance on revoke)
  // using fresh DB rows so concurrent approvals from other offices are never overwritten.
  const syncPostValidationCleanup = async (studentIds, cleanOffice, newStatus) => {
    const { data: freshRows, error: fetchErr } = await supabase
      .from('students')
      .select('id, requirement_approvals, office_clearances')
      .in('id', studentIds);

    if (fetchErr || !freshRows) {
      console.error('Failed to fetch fresh student rows for post-validation sync:', fetchErr);
      return null;
    }

    const updatedMap = new Map();
    await Promise.all(freshRows.map(async (row) => {
      const nextApprovals = { ...(row.requirement_approvals || {}), [cleanOffice]: newStatus };
      const hadOverride = Object.prototype.hasOwnProperty.call(nextApprovals, `${cleanOffice}_overridden`);
      if (hadOverride) delete nextApprovals[`${cleanOffice}_overridden`];

      const nextClearances = { ...(row.office_clearances || {}) };
      let clearanceReverted = false;
      if (newStatus === 'Pending') {
        if (nextClearances[effectiveClearanceKey] === 'Cleared') {
          nextClearances[effectiveClearanceKey] = 'Pending';
          clearanceReverted = true;
        }
        if (nextClearances[cleanOffice] === 'Cleared') {
          nextClearances[cleanOffice] = 'Pending';
          clearanceReverted = true;
        }
      }

      if (hadOverride || clearanceReverted) {
        const payload = { requirement_approvals: nextApprovals };
        if (clearanceReverted) payload.office_clearances = nextClearances;
        const { error: dbErr } = await supabase.from('students').update(payload).eq('id', row.id);
        if (dbErr) throw dbErr;
      }

      updatedMap.set(row.id, {
        requirement_approvals: nextApprovals,
        ...(clearanceReverted ? { office_clearances: nextClearances } : {}),
      });
    }));

    return updatedMap;
  };

  const getValidationStatus = (s) => {
    // Check canonical name, then old session name, then old normalized name — for full backward compat
    return s.requirement_approvals?.[office] ||
           s.requirement_approvals?.[rawSessionOffice] ||
           s.requirement_approvals?.[legacyOffice] ||
           'Pending';
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleStudents.filter(s => {
      const valStatus = getValidationStatus(s);
      const matchSearch = !q || (s.name?.toLowerCase() || '').includes(q) || (s.id?.toLowerCase() || '').includes(q);
      const matchStatus = activeStatusFilters.length === 0 || activeStatusFilters.includes(valStatus);
      const matchYear = activeYearFilters.length === 0 || activeYearFilters.includes(s.yearLevel);
      const resolvedDept = resolveStudentDeptCode(s, departments);
      let matchAcademic = true;
      if (activeCourseFilters.length > 0 && activeDeptFilters.length > 0) {
        const deptWithoutCourses = activeDeptFilters.some(dCode => {
          const dObj = departments.find(d => d.code === dCode);
          return dCode === resolvedDept && (!dObj?.assignedCourses || dObj.assignedCourses.length === 0);
        });
        matchAcademic = activeCourseFilters.includes(s.course) || deptWithoutCourses;
      } else if (activeCourseFilters.length > 0) {
        matchAcademic = activeCourseFilters.includes(s.course);
      } else if (activeDeptFilters.length > 0) {
        matchAcademic = activeDeptFilters.includes(resolvedDept);
      }
      return matchSearch && matchStatus && matchYear && matchAcademic;
    }).toSorted((a, b) => {
      const factor = sortConfig.direction === 'ascending' ? 1 : -1;
      if (sortConfig.key === 'id') return factor * tableTextCollator.compare(a.id || '', b.id || '');
      if (sortConfig.key === 'course') return factor * tableTextCollator.compare(a.course || '', b.course || '');
      if (sortConfig.key === 'year') return factor * tableTextCollator.compare(a.yearLevel || '', b.yearLevel || '');
      return factor * tableTextCollator.compare(a.lastname || a.name || '', b.lastname || b.name || '');
    });
  }, [visibleStudents, search, activeStatusFilters, activeCourseFilters, activeYearFilters, activeDeptFilters, office, departments, sortConfig]);

  const pagination = useMemo(
    () => paginateList(filtered, currentPage, itemsPerPage),
    [filtered, currentPage, itemsPerPage]
  );
  const paginatedStudents = pagination.items;

  useEffect(() => {
    setCurrentPage(1);
    setSelectedStudents([]);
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
    const newStatus = action === 'approve' ? 'Approved' : 'Pending';
    const studentDept = resolveStudentDeptCode(student, departments);
    const alreadySignedBySignatory = newStatus === 'Pending' && isOfficeClearedForStudent(student.office_clearances, office, studentDept);

    if (alreadySignedBySignatory) {
      const confirmed = await showConfirm(
        `${student.name} already has signatory clearance for ${office}. Revoking requirement validation will also revert their ${office} clearance back to Pending. Continue?`,
        'Confirm Revoke Validation',
        true
      );
      if (!confirmed) return;
    }

    const enteredKey = await requestSecretKey(student);
    if (!enteredKey) return;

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
      const cleanOffice = data.office || office;
      try {
        const updatedMap = await syncPostValidationCleanup([student.id], cleanOffice, newStatus);
        if (updatedMap?.has(student.id)) {
          const patch = updatedMap.get(student.id);
          setStudents(prev => prev.map(s => (s.id === student.id ? { ...s, ...patch } : s)));
        }
      } catch (syncErr) {
        console.error('Post-validation sync failed:', syncErr);
        showToast('Validation updated, but syncing override/clearance state had an issue. Please refresh.', 'error');
        return;
      }

      showToast(`${student.name} — Requirements ${newStatus}!`);
      const actionLabel = newStatus === 'Approved' ? 'Approved Requirements' : 'Revoked Requirement Approval';
      if (logAction) logAction(currentUser, actionLabel, `Student: ${student.name} (${student.id}) — Office: ${office} → ${newStatus}`);
    } else {
      showToast(data?.message || 'Failed to update requirement', 'error');
    }
  };

  const handleBulkAction = async (actionType) => {
    const targetStudents = filtered.filter(s => selectedStudents.includes(s.id));
    const visibleSelectedIds = targetStudents.map(s => s.id);
    if (visibleSelectedIds.length === 0) {
      return showToast('No visible selected students to update.', 'error');
    }

    const signedCount = actionType === 'Pending'
      ? targetStudents.filter(s => isOfficeClearedForStudent(s.office_clearances, office, resolveStudentDeptCode(s, departments))).length
      : 0;

    const actionName = actionType === 'Approved' ? 'approve requirements for' : 'revoke requirement approval for';
    const extraWarn = signedCount > 0 ? ` Note: ${signedCount} student(s) already have signatory clearance for ${office}, which will also be reverted to Pending.` : '';
    if (!await showConfirm(`Are you sure you want to ${actionName} ${visibleSelectedIds.length} selected students at once?${extraWarn}`)) return;

    const enteredKey = await requestSecretKey({ name: `${visibleSelectedIds.length} selected student(s)` });
    if (!enteredKey) return;

    // Use RPC for authorization and bulk update
    const { data, error } = await supabase.rpc('verify_and_validate_bulk_requirements', {
      p_validator_email: currentUser?.email,
      p_validator_id: currentUser?.id,
      p_student_ids: visibleSelectedIds,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: actionType
    });

    if (error) {
      showToast(error.message || 'Authorization failed', 'error');
    } else if (data?.success) {
      const cleanOffice = data.office || office;
      try {
        const updatedMap = await syncPostValidationCleanup(visibleSelectedIds, cleanOffice, actionType);
        if (updatedMap) {
          setStudents(prev => prev.map(s => (updatedMap.has(s.id) ? { ...s, ...updatedMap.get(s.id) } : s)));
        }
      } catch (syncErr) {
        console.error('Bulk post-validation sync failed:', syncErr);
        showToast('Bulk validation updated, but syncing override/clearance state had an issue. Please refresh.', 'error');
        return;
      }

      showToast(`Successfully ${actionType === 'Approved' ? 'approved' : 'revoked'} requirements for ${visibleSelectedIds.length} students!`);
      const bulkActionLabel = actionType === 'Approved' ? 'Bulk Approved Requirements' : 'Bulk Revoked Requirement Approval';
      if (logAction) logAction(currentUser, bulkActionLabel, `Office: ${office} | ${visibleSelectedIds.length} students updated`);
      setSelectedStudents([]);
    } else {
      showToast(data?.message || 'Failed to update students', 'error');
    }
  };

  const handleApproveAll = async () => {
    const toUpdateIds = filtered.filter(s => getValidationStatus(s) !== 'Approved').map(s => s.id);
    if (toUpdateIds.length === 0) return showToast('All displayed students are already approved!', 'error');

    if (!await showConfirm(`Approve requirements for ${toUpdateIds.length} pending student(s) in the current view at ${office}?`)) return;
    const enteredKey = await requestSecretKey({ name: `${toUpdateIds.length} pending student(s)` });
    if (!enteredKey) return;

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
      const cleanOffice = data.office || office;
      try {
        const updatedMap = await syncPostValidationCleanup(toUpdateIds, cleanOffice, 'Approved');
        if (updatedMap) {
          setStudents(prev => prev.map(s => (updatedMap.has(s.id) ? { ...s, ...updatedMap.get(s.id) } : s)));
        }
      } catch (syncErr) {
        console.error('Approve-all post-validation sync failed:', syncErr);
        showToast('Approvals saved, but clearing override flags had an issue. Please refresh.', 'error');
        return;
      }
      showToast(`Approved requirements for ${toUpdateIds.length} students!`);
      if (logAction) logAction(currentUser, 'Bulk Approved All Requirements', `Office: ${office} | Approved ${toUpdateIds.length} students`);
    } else {
      showToast(data?.message || 'Failed to approve students', 'error');
    }
  };

  const handleRevokeAll = async () => {
    const targetStudents = filtered.filter(s => getValidationStatus(s) === 'Approved');
    const toUpdateIds = targetStudents.map(s => s.id);
    if (toUpdateIds.length === 0) return showToast('No approved students in the current view to revoke.', 'error');

    const signedCount = targetStudents.filter(s => isOfficeClearedForStudent(s.office_clearances, office, resolveStudentDeptCode(s, departments))).length;
    const extraWarn = signedCount > 0 ? ` Note: ${signedCount} student(s) already have signatory clearance for ${office}, which will also be reverted to Pending.` : '';

    if (!await showConfirm(`Remove requirement approval for ALL ${toUpdateIds.length} approved student(s) in the current view at ${office}? This is a major action.${extraWarn}`, 'Confirm Revoke All', true)) return;
    const enteredKey = await requestSecretKey({ name: `${toUpdateIds.length} approved student(s)` });
    if (!enteredKey) return;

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
      const cleanOffice = data.office || office;
      try {
        const updatedMap = await syncPostValidationCleanup(toUpdateIds, cleanOffice, 'Pending');
        if (updatedMap) {
          setStudents(prev => prev.map(s => (updatedMap.has(s.id) ? { ...s, ...updatedMap.get(s.id) } : s)));
        }
      } catch (syncErr) {
        console.error('Revoke-all post-validation sync failed:', syncErr);
        showToast('Revocations saved, but syncing clearance state had an issue. Please refresh.', 'error');
        return;
      }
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
          <h2 className="font-academic text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Requirement Validation</h2>
          <p className="text-slate-500 dark:text-slate-400">Approve or reject student requirements strictly for {office}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {signingEnabled && (
            <>
              <button onClick={handleApproveAll} className="bg-svci-navy text-white px-4 py-2 rounded-lg font-bold hover:bg-blue-800 transition shadow-md flex items-center gap-2 text-sm">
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
        <input type="text" placeholder="Search records by Student ID or Name..." value={search} onChange={(e) => setSearch(e.target.value)} className="p-3 border border-slate-300 dark:border-slate-600 rounded-xl text-sm w-full bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-svci-navy shadow-sm transition" />

        <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border dark:border-slate-700/50 space-y-3 mb-4">
          <div className="flex flex-wrap gap-x-6 gap-y-3 items-start">
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Status</span>
              <div className="flex gap-1.5">
                {['Pending', 'Approved'].map(f => (
                  <button key={f} onClick={() => toggleFilter(setActiveStatusFilters, activeStatusFilters, f)}
                    className={`px-2.5 py-1 rounded-md text-xs font-black uppercase tracking-wide transition-colors border-2 ${activeStatusFilters.includes(f) ? (f === 'Approved' ? 'bg-emerald-500 text-white border-emerald-600' : 'bg-amber-500 text-white border-amber-600') : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`}>
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Year Level</span>
              <div className="flex flex-wrap gap-1.5">
                {(office === 'ROTC/CWTS' ? yearLevels.filter(y => isFirstYearStudent(y)) : yearLevels).map(y => (
                  <button key={y} onClick={() => toggleFilter(setActiveYearFilters, activeYearFilters, y)}
                    className={`px-2.5 py-1 rounded-md text-xs font-black transition-colors border-2 ${activeYearFilters.includes(y) ? 'bg-svci-navy text-white border-blue-800' : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`}>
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
                    className={`px-1.5 py-1 rounded-md text-[11px] font-black transition-colors border-2 truncate ${activeCourseFilters.includes(c.code) ? 'bg-svci-navy text-white border-blue-800' : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`} title={c.name}>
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
                      className={`px-1.5 py-1 rounded-md text-[11px] font-black transition-colors border-2 truncate ${activeDeptFilters.includes(d.code) ? 'bg-violet-600 text-white border-violet-700' : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`} title={d.name}>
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
          <div className="flex bg-svci-navy/10 text-svci-navy dark:bg-blue-900/30 dark:text-blue-400 px-5 py-2.5 rounded-full font-black text-sm items-center gap-3">
            <span className="flex h-3 w-3 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-svci-navy/50 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-svci-navy"></span></span>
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
        <div role="region" aria-label="Validator Student List" tabIndex={0} className="overflow-x-auto border dark:border-slate-700 rounded-lg">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-100 dark:bg-slate-900 border-b dark:border-slate-700">
              <tr>
                <th scope="col" className="p-4 w-12">
                  <input type="checkbox" aria-label="Select all visible students" checked={filtered.length > 0 && selectedStudents.length === Math.min(filtered.length, 20)} onChange={toggleSelectAll} className="w-5 h-5 rounded-lg border-slate-300 text-svci-navy focus:ring-svci-navy bg-slate-50 dark:bg-slate-700 cursor-pointer" />
                </th>
                <SortableTh label="Student ID" sortKey="id" sortConfig={sortConfig} onSort={toggleSort} className="text-slate-600 dark:text-slate-300" />
                <SortableTh label="Full Name" sortKey="name" sortConfig={sortConfig} onSort={toggleSort} className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.12)]" />
                <SortableTh label="Course" sortKey="course" sortConfig={sortConfig} onSort={toggleSort} className="text-slate-600 dark:text-slate-300" />
                <th scope="col" className="p-4 font-black text-slate-600 dark:text-slate-300">Department</th>
                <SortableTh label="Year" sortKey="year" sortConfig={sortConfig} onSort={toggleSort} className="text-slate-600 dark:text-slate-300" />
                <th scope="col" className="p-4 font-black text-slate-600 dark:text-slate-300">Requirement Status</th>
                <th scope="col" className="p-4 font-black text-slate-600 dark:text-slate-300 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {paginatedStudents.map(s => {
                const valStatus = getValidationStatus(s);
                const isSelected = selectedStudents.includes(s.id);
                return (
                  <tr key={s.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}>
                    <td className="p-4">
                      <input type="checkbox" checked={isSelected} onChange={() => toggleSelection(s.id)} className="w-5 h-5 rounded-lg border-slate-300 text-svci-navy focus:ring-svci-navy bg-slate-50 dark:bg-slate-700 cursor-pointer" />
                    </td>
                    <td className="p-4 font-bold text-slate-700 dark:text-slate-200">{s.id}</td>
                    <td className="p-4 font-bold text-slate-800 dark:text-white sticky left-0 z-10 bg-white dark:bg-slate-900 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">{s.name || `${s.firstname || ''} ${s.lastname || ''}`.trim() || '—'}</td>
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

      <SecretKeyModal
        isOpen={!!keyModalState}
        title="Confirm Validation"
        subtitle="Enter your secret key to continue"
        targetLabel="Validation Target"
        targetTitle={keyModalState?.student?.name || `${keyModalState?.student?.firstname || ''} ${keyModalState?.student?.lastname || ''}`.trim() || 'Student'}
        targetInitials={`${keyModalState?.student?.firstname?.[0] || keyModalState?.student?.name?.[0] || '?'}${keyModalState?.student?.lastname?.[0] || ''}`}
        keyInput={keyInput}
        onKeyInputChange={setKeyInput}
        showSecretKey={showSecretKey}
        onShowSecretKey={() => setShowSecretKey(true)}
        onHideSecretKey={() => setShowSecretKey(false)}
        onCancel={() => { setKeyModalState(null); keyModalState?.resolve(null); setShowSecretKey(false); }}
        onConfirm={handleKeySubmit}
      />
    </div>
  );
};

export default ValidatorStudentsPage;
