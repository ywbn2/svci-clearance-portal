import React, { useState, useContext, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import { CheckCircleIcon, XCircleIcon, AlertTriangleIcon, LockIcon, DownloadIcon, StudentsIcon, ClockIcon, ShieldIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import * as XLSX from 'xlsx';
import { Card, SecretKeyModal } from '../../components/Navigation';
import { TablePagination, SortableTh, tableTextCollator } from '../../components/TablePagination';
import { resolveStudentDeptCode, getDeptFilterToggleNext, paginateList, isStudentInDepartmentScope, isFirstYearStudent, isOfficeClearedForStudent } from '../../utils/helpers';
import { getDownstreamDependencies } from '../../utils/dependencyHelpers';


const SignatoryStudentsPage = () => {
  const { students, setStudents, currentUser, showToast, showConfirm, logAction, courses, departments, yearLevels, signingEnabled, validators: contextValidators, officeDependencies, isOfficeLocked, getOfficeDependencyList, signatories } = useContext(AppContext);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [selectedStudents, setSelectedStudents] = useState([]);
  
  // Use validators directly from AppContext — it already subscribes to real-time changes globally.
  // No need for a local duplicate subscription or state.
  const validatorsList = contextValidators || [];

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

  // Dept-scoping: a signatory is dept-scoped if and only if they have a dept_code assigned.
  // Uses resolveStudentDeptCode (course-first, then s.dept fallback) so Admin, Student, Signatory, and Validator agree.
  const actualDeptCode = (currentUser?.dept_code || '').trim();
  const isDeptSpecific = !!actualDeptCode;
  const userDeptCode = actualDeptCode.toLowerCase();
  const targetDept = departments.find(d => (d.code || '').toLowerCase() === userDeptCode);
  const assignedCourses = targetDept?.assignedCourses || [];

  let visibleStudents = isDeptSpecific
    ? students.filter(s => isStudentInDepartmentScope(s, actualDeptCode, departments))
    : students;

  if (currentUser?.office === 'ROTC/CWTS') {
    visibleStudents = visibleStudents.filter(s => isFirstYearStudent(s.yearLevel || s.year_level));
  }

  // The key the RPC actually writes to in office_clearances.
  // For dept-scoped signatories (have dept_code), the RPC uses "DEPTCODE OfficeName" (e.g. "CSD Department Dean").
  // For global signatories (no dept_code), it uses just "OfficeName".
  const effectiveOfficeKey = actualDeptCode
    ? `${actualDeptCode} ${currentUser?.office || ''}`
    : (currentUser?.office || '');

  // Get the clearance status for a student for THIS signatory's office.
  // Always checks effectiveOfficeKey first (the key the RPC actually writes);
  // falls back to the raw office name for backward compat with older records.
  const getCurrentClearanceStatus = (s) => {
    const clears = s.office_clearances || {};
    if (clears[effectiveOfficeKey] !== undefined) return clears[effectiveOfficeKey];
    const rawKey = currentUser?.office;
    if (rawKey && clears[rawKey] !== undefined) return clears[rawKey];
    return 'Pending';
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

  // Check if a validator is assigned to this signatory's office context
  const currentUserDeptCode = (currentUser?.dept_code || '').trim().toUpperCase();
  const currentUserOffice = normalizeOfficeName(currentUser?.office);

  const officeHasValidator = (validatorsList || []).some(v => {
    const vOffice = normalizeOfficeName(v.office);
    const vDept = (v.dept_code || '').trim().toUpperCase();

    // Office must match exactly (after normalization)
    if (vOffice !== currentUserOffice) return false;

    if (currentUserDeptCode && vDept) {
      // Both are dept-scoped — dept codes must match
      return vDept === currentUserDeptCode;
    }

    if (!currentUserDeptCode && !vDept) {
      // Both are global (no dept) — office match is enough
      return true;
    }

    // One is dept-scoped and the other is global — not a match
    return false;
  });

  // Helper: check if validator has approved this student for this office (or overridden)
  const isValidatorApproved = (student) => {
    if (!officeHasValidator) return true; // No validator assigned → treat as always approved
    const approvals = student.requirement_approvals || {};
    // Check the validator's canonical DB office key first and honor explicit 'Pending'
    const matchingValidator = (validatorsList || []).find(v => {
      const vOffice = normalizeOfficeName(v.office);
      const vDept = (v.dept_code || '').trim().toUpperCase();
      if (vOffice !== currentUserOffice) return false;
      if (currentUserDeptCode && vDept) return vDept === currentUserDeptCode;
      if (!currentUserDeptCode && !vDept) return true;
      return false;
    });
    if (matchingValidator && Object.prototype.hasOwnProperty.call(approvals, matchingValidator.office)) {
      return approvals[matchingValidator.office] === 'Approved';
    }
    if (Object.prototype.hasOwnProperty.call(approvals, currentUserOffice)) {
      return approvals[currentUserOffice] === 'Approved';
    }
    if (currentUser?.office && Object.prototype.hasOwnProperty.call(approvals, currentUser.office)) {
      return approvals[currentUser.office] === 'Approved';
    }
    return false;
  };

  const isStudentLockedForOffice = (student) => {
    const deptCode = resolveStudentDeptCode(student, departments);
    return isOfficeLocked(currentUser?.office, student.office_clearances, deptCode, student.yearLevel || student.year_level);
  };

  // Helper: check if validator approval was specifically overridden by a signatory
  const isValidatorOverridden = (student) => {
    if (!officeHasValidator) return false;
    const approvals = student.requirement_approvals || {};
    const matchingValidator = (validatorsList || []).find(v => {
      const vOffice = normalizeOfficeName(v.office);
      const vDept = (v.dept_code || '').trim().toUpperCase();
      if (vOffice !== currentUserOffice) return false;
      if (currentUserDeptCode && vDept) return vDept === currentUserDeptCode;
      if (!currentUserDeptCode && !vDept) return true;
      return false;
    });
    if (matchingValidator) {
      return approvals[matchingValidator.office + '_overridden'] === true;
    }
    return approvals[currentUserOffice + '_overridden'] === true || approvals[currentUser?.office + '_overridden'] === true;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleStudents.filter(s => {
      const clearanceStatus = getCurrentClearanceStatus(s);
      const matchSearch = !q || (s.name?.toLowerCase() || '').includes(q) || (s.id?.toLowerCase() || '').includes(q);
      const matchStatus = activeStatusFilters.length === 0 || activeStatusFilters.includes(clearanceStatus);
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
  }, [visibleStudents, search, activeStatusFilters, activeCourseFilters, activeYearFilters, activeDeptFilters, departments, sortConfig]);

  const validatorReadyCount = useMemo(
    () => filtered.filter(s => isValidatorApproved(s) && getCurrentClearanceStatus(s) !== 'Cleared' && !isStudentLockedForOffice(s)).length,
    [filtered, validatorsList, currentUser, officeDependencies, departments]
  );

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

  // ── Secret Key Modal state (must be declared before any function that uses it) ──
  const [keyModalState, setKeyModalState] = useState(null); // { student, resolve }
  const [keyInput, setKeyInput] = useState('');
  const [showSecretKey, setShowSecretKey] = useState(false);

  const requestSecretKey = (student, action = 'Cleared') => {
    return new Promise((resolve) => {
      setKeyInput('');
      setShowSecretKey(false);
      setKeyModalState({ student, action, resolve });
    });
  };

  const handleKeySubmit = () => {
    const localModalState = keyModalState;
    setKeyModalState(null);
    setShowSecretKey(false);
    localModalState?.resolve(keyInput);
  };

  const exportToExcel = () => {
    try {
      const office = currentUser?.office || 'Unknown Office';
      const headerRow = officeHasValidator 
        ? ['ID', 'Full Name', 'Course', 'Department', 'Year Level', 'Validator Approval', `${office} Signatory Status`]
        : ['ID', 'Full Name', 'Course', 'Department', 'Year Level', `${office} Signatory Status`];

      const rows = filtered.map(s => {
        const isSigned = getCurrentClearanceStatus(s) === 'Cleared';
        const row = [
          s.id || '—',
          s.name || `${s.firstname || ''} ${s.lastname || ''}`.trim() || '—',
          s.course || '—',
          resolveStudentDeptCode(s, departments) || '—',
          s.yearLevel || '—'
        ];
        
        if (officeHasValidator) {
          row.push(isValidatorApproved(s) ? 'Approved' : 'Pending');
        }
        
        row.push(isSigned ? 'Signed' : 'Unsigned');
        return row;
      });

      const worksheetData = [headerRow, ...rows];
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      
      const colWidths = Array(headerRow.length).fill({ wch: 15 });
      colWidths[1] = { wch: 30 }; // wider name
      if (officeHasValidator) {
        colWidths[5] = { wch: 18 }; // Validator Approval
        colWidths[6] = { wch: 18 }; // Signatory Status
      } else {
        colWidths[5] = { wch: 18 }; // Signatory Status
      }
      worksheet['!cols'] = colWidths;

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Clearance Masterlist");
      
      // Sanitizing office name for filename
      const safeOfficeName = (currentUser?.office || 'Signatory').replace(/[^a-z0-9]/gi, '_');
      const fileName = `${safeOfficeName}_Masterlist_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(workbook, fileName);

      showToast('Excel exported successfully!', 'success');
      if (logAction) logAction(currentUser, 'Exported Excel', `Exported Signatory Masterlist as Excel with ${filtered.length} records`);
    } catch (err) {
      alert("EXCEL EXPORT ERROR:\n" + err.message + "\n\n" + err.stack);
      console.error(err);
    }
  };

  const handleBulkAction = async (actionType) => {
    const office = currentUser?.office;
    const targetStudents = filtered.filter(s => selectedStudents.includes(s.id));
    if (targetStudents.length === 0) {
      return showToast('No visible selected students to update.', 'error');
    }

    if (actionType === 'Cleared') {
      const lockedStudents = targetStudents.filter(s => isStudentLockedForOffice(s));
      if (lockedStudents.length > 0) {
        const prereqs = getOfficeDependencyList(office, lockedStudents[0]?.yearLevel || lockedStudents[0]?.year_level).join(', ');
        showToast(`${lockedStudents.length} selected student(s) are locked until prerequisite office(s) are cleared: ${prereqs}.`, 'error');
        return;
      }
      if (officeHasValidator) {
        const withoutValidatorApproval = targetStudents.filter(s => !isValidatorApproved(s));
        if (withoutValidatorApproval.length > 0) {
          showToast(`${withoutValidatorApproval.length} selected student(s) have not been approved by Validator yet. Only students with Validator approval can be approved by you.`, 'error');
          return;
        }
      }
    }
    const targetIds = targetStudents.map(s => s.id);
    const enteredKey = await requestSecretKey({ name: `${targetIds.length} selected student(s)`, office_clearances: {} }, actionType);
    if (!enteredKey) return;

    const actionName = actionType === 'Cleared' ? 'approve' : 'remove approval for';
    if (await showConfirm(`Are you sure you want to ${actionName} clearance for ${targetIds.length} selected students at once?`)) {
      const { data, error } = await supabase.rpc('verify_and_bulk_sign_clearance', {
        p_signatory_email: currentUser?.email,
        p_student_ids: targetIds,
        p_entered_key: enteredKey,
        p_office_name: office,
        p_action: actionType
      });

      if (error) {
        showToast(error.message, 'error');
      } else if (data.success) {
        setStudents(prev => prev.map(s => {
          if (!targetIds.includes(s.id)) return s;
          return { ...s, office_clearances: { ...(s.office_clearances || {}), [data.key || effectiveOfficeKey]: actionType } };
        }));
        
        showToast(data.message);
        const bulkActionLabel = actionType === 'Cleared' ? 'Bulk Approved Clearance' : 'Bulk Revoked Clearance';
        if (logAction) logAction(currentUser, bulkActionLabel, `Office: ${office} | ${targetIds.length} students updated`);
        setSelectedStudents([]);
      } else {
        showToast(data.message, 'error');
      }
    }
  };

  const handleApproveAll = async () => {
    if (filtered.length === 0) return showToast('No students to approve.', 'error');
    const office = currentUser?.office;

    const pendingFiltered = filtered.filter(s => getCurrentClearanceStatus(s) !== 'Cleared');
    if (pendingFiltered.length === 0) return showToast('All displayed students are already approved!', 'error');

    const lockedStudents = pendingFiltered.filter(s => isStudentLockedForOffice(s));
    if (lockedStudents.length > 0) {
      const prereqs = getOfficeDependencyList(office, lockedStudents[0]?.yearLevel || lockedStudents[0]?.year_level).join(', ');
      return showToast(`${lockedStudents.length} displayed student(s) are locked until prerequisite office(s) are cleared: ${prereqs}.`, 'error');
    }

    // Check validator approval for all pending students (only if office has a validator assigned)
    if (officeHasValidator) {
      const withoutValidatorApproval = pendingFiltered.filter(s => !isValidatorApproved(s));
      if (withoutValidatorApproval.length > 0) {
        showToast(`${withoutValidatorApproval.length} displayed student(s) have not been approved by Validator. Only students with Validator approval can be approved.`, 'error');
        return;
      }
    }
    const toUpdateIds = pendingFiltered.map(s => s.id);
    const enteredKey = await requestSecretKey({ name: `all ${toUpdateIds.length} displayed student(s)`, office_clearances: {} }, 'Cleared');
    if (!enteredKey) return;
    if (!await showConfirm(`Approve clearance for ALL ${toUpdateIds.length} displayed students at ${office}? This cannot be undone easily.`)) return;

    const { data, error } = await supabase.rpc('verify_and_bulk_sign_clearance', {
      p_signatory_email: currentUser?.email,
      p_student_ids: toUpdateIds,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: 'Cleared'
    });

    if (error) {
      showToast(error.message, 'error');
    } else if (data.success) {
      setStudents(prev => prev.map(s => {
        if (!toUpdateIds.includes(s.id)) return s;
        return { ...s, office_clearances: { ...(s.office_clearances || {}), [data.key || effectiveOfficeKey]: 'Cleared' } };
      }));
      showToast(`Approved clearance for ${toUpdateIds.length} students!`);
      if (logAction) logAction(currentUser, 'Bulk Approved All', `Office: ${office} | Approved ${toUpdateIds.length} students`);
    } else {
      showToast(data.message, 'error');
    }
  };

  const handleApproveAllValidatorReady = async () => {
    if (filtered.length === 0) return showToast('No students to approve.', 'error');
    const office = currentUser?.office;

    const toUpdateIds = filtered
      .filter(s => isValidatorApproved(s) && getCurrentClearanceStatus(s) !== 'Cleared' && !isStudentLockedForOffice(s))
      .map(s => s.id);

    if (toUpdateIds.length === 0) {
      return showToast('No unlocked validator-approved students pending signatory clearance in the current view.', 'error');
    }

    const awaitingValidator = filtered.filter(
      s => !isValidatorApproved(s) && getCurrentClearanceStatus(s) !== 'Cleared'
    ).length;

    const enteredKey = await requestSecretKey({
      name: `${toUpdateIds.length} validator-ready student(s)`,
      office_clearances: {},
    }, 'Cleared');
    if (!enteredKey) return;

    const confirmMessage = awaitingValidator > 0
      ? `Approve clearance for ${toUpdateIds.length} validator-ready student(s)? ${awaitingValidator} other displayed student(s) still awaiting validator approval will be skipped.`
      : `Approve clearance for ${toUpdateIds.length} validator-ready student(s) at ${office}?`;

    if (!await showConfirm(confirmMessage)) return;

    const { data, error } = await supabase.rpc('verify_and_bulk_sign_clearance', {
      p_signatory_email: currentUser?.email,
      p_student_ids: toUpdateIds,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: 'Cleared',
    });

    if (error) {
      showToast(error.message, 'error');
    } else if (data.success) {
      setStudents(prev => prev.map(s => {
        if (!toUpdateIds.includes(s.id)) return s;
        return { ...s, office_clearances: { ...(s.office_clearances || {}), [data.key || effectiveOfficeKey]: 'Cleared' } };
      }));
      showToast(`Approved clearance for ${toUpdateIds.length} validator-ready student(s)!`);
      if (logAction) {
        logAction(
          currentUser,
          'Bulk Approved Validator-Ready',
          `Office: ${office} | Approved ${toUpdateIds.length} students`
        );
      }
    } else {
      showToast(data.message, 'error');
    }
  };

  const handleRevokeAll = async () => {
    const office = currentUser?.office;
    const toUpdateIds = filtered.filter(s => getCurrentClearanceStatus(s) === 'Cleared').map(s => s.id);
    if (toUpdateIds.length === 0) return showToast('No approved students in the current view to revoke.', 'error');

    const enteredKey = await requestSecretKey({ name: `all ${toUpdateIds.length} approved student(s)`, office_clearances: { [office]: 'Cleared' } }, 'Pending');
    if (!enteredKey) return;
    if (!await showConfirm(`Remove clearance approval for ALL ${toUpdateIds.length} approved student(s) in the current view at ${office}? This is a major action.`, 'Confirm Revoke All', true)) return;

    const { data, error } = await supabase.rpc('verify_and_bulk_sign_clearance', {
      p_signatory_email: currentUser?.email,
      p_student_ids: toUpdateIds,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: 'Pending'
    });

    if (error) {
      showToast(error.message, 'error');
    } else if (data.success) {
      setStudents(prev => prev.map(s => {
        if (!toUpdateIds.includes(s.id)) return s;
        return { ...s, office_clearances: { ...(s.office_clearances || {}), [data.key || effectiveOfficeKey]: 'Pending' } };
      }));
      showToast(`Revoked clearance for ${toUpdateIds.length} students.`, 'error');
      if (logAction) logAction(currentUser, 'Bulk Revoked All', `Office: ${office} | Revoked ${toUpdateIds.length} students`);
    } else {
      showToast(data.message, 'error');
    }
  };


  const toggleClearance = async (student) => {
    const office = currentUser?.office;

    const currentStatus = getCurrentClearanceStatus(student);
    const newStatus = currentStatus === 'Pending' ? 'Cleared' : 'Pending';

    // If approving (going Pending → Cleared), check prerequisite dependencies & validator approval
    if (newStatus === 'Cleared' && isStudentLockedForOffice(student)) {
      const prereqs = getOfficeDependencyList(office, student.yearLevel || student.year_level).join(', ');
      return showToast(`${student.name} cannot be cleared until prerequisite office(s) are cleared first: ${prereqs}.`, 'error');
    }
    if (newStatus === 'Cleared' && officeHasValidator && !isValidatorApproved(student)) {
      return showToast(`${student.name} must be approved by the Validator before you can clear them.`, 'error');
    }

    // If revoking (Cleared → Pending), warn if downstream offices that depend on this office are already cleared
    if (newStatus === 'Pending') {
      const deptCode = resolveStudentDeptCode(student, departments);
      const downstreamCleared = getDownstreamDependencies(office, officeDependencies).filter(
        depOffice => isOfficeClearedForStudent(student.office_clearances, depOffice, deptCode)
      );
      if (downstreamCleared.length > 0) {
        const proceed = await showConfirm(
          `${student.name} is already cleared by downstream office(s) that depend on ${office}: ${downstreamCleared.join(', ')}. Revoking your clearance will leave those downstream offices cleared while ${office} is Pending. Continue?`,
          'Downstream Offices Already Cleared',
          true
        );
        if (!proceed) return;
      }
    }

    const enteredKey = await requestSecretKey(student, newStatus);
    if (!enteredKey) return;

    const { data, error } = await supabase.rpc('verify_and_sign_clearance', {
      p_signatory_email: currentUser?.email,
      p_student_id: student.id,
      p_entered_key: enteredKey,
      p_office_name: office,
      p_action: newStatus
    });

    if (error) {
      showToast(error.message, 'error');
    } else if (data.success) {
      // Use data.key from RPC (the exact key it wrote) for accurate local state update
      const savedKey = data.key || effectiveOfficeKey;
      setStudents(prev => prev.map(s => s.id === student.id ? { ...s, office_clearances: { ...(s.office_clearances || {}), [savedKey]: newStatus } } : s));
      showToast(`${student.name} — ${office}: ${newStatus}!`);
      const actionLabel = newStatus === 'Cleared' ? 'Approved Clearance' : 'Revoked Clearance';
      if (logAction) logAction(currentUser, actionLabel, `Student: ${student.name} (${student.id}) — Office: ${office} → ${newStatus}`);
    } else {
      showToast(data.message, 'error');
    }
  };

  // ── Validation Override ──
  // Allows a signatory to bypass the validator step when the validator is unavailable.
  // Requires the signatory's own secret key for identity verification, and logs the
  // override permanently in the audit trail.
  const handleValidationOverride = async (student) => {
    const office = currentUser?.office;

    // Find the validator assigned to this signatory's office
    const matchingValidator = (validatorsList || []).find(v => {
      const vOffice = normalizeOfficeName(v.office);
      const vDept = (v.dept_code || '').trim().toUpperCase();
      if (vOffice !== currentUserOffice) return false;
      if (currentUserDeptCode && vDept) return vDept === currentUserDeptCode;
      if (!currentUserDeptCode && !vDept) return true;
      return false;
    });

    if (!matchingValidator) {
      return showToast('Could not locate the assigned validator for this office.', 'error');
    }

    const validatorOfficeKey = matchingValidator.office;
    const studentName = student.name || `${student.firstname || ''} ${student.lastname || ''}`.trim();

    // Require the signatory's own secret key to confirm identity (verified server-side via RPC)
    const enteredKey = await requestSecretKey(student, 'Override');
    if (!enteredKey) return;

    const { data, error } = await supabase.rpc('verify_and_override_validation', {
      p_signatory_email: currentUser?.email,
      p_entered_key: enteredKey,
      p_student_ids: [student.id],
      p_validator_office: validatorOfficeKey,
      p_action: 'Override',
      p_effective_office_key: null,
    });

    if (error) {
      return showToast(`Override failed: ${error.message}`, 'error');
    }
    if (!data?.success) {
      return showToast(data?.message || 'Incorrect secret key. The override was NOT applied.', 'error');
    }

    const updatedApprovals = {
      ...(student.requirement_approvals || {}),
      [validatorOfficeKey]: 'Approved',
      [validatorOfficeKey + '_overridden']: true,
    };

    // Update local state immediately so UI reflects the change
    setStudents(prev => prev.map(s =>
      s.id === student.id
        ? { ...s, requirement_approvals: updatedApprovals }
        : s
    ));

    showToast(`Validation overridden for ${studentName}. Clearance approval is now available.`);

    // Permanent audit log entry — includes ISO timestamp for traceability
    const overrideTimestamp = new Date().toISOString();
    if (logAction) {
      logAction(
        currentUser,
        'Validation Override',
        `Signatory "${currentUser?.name || currentUser?.email}" overrode validator approval — Student: ${studentName} (${student.id}) | Office: ${office} | Validator Office: ${validatorOfficeKey} | Overridden at: ${overrideTimestamp}`
      );
    }
  };

  // ── Bulk Validation Override ──
  // Allows a signatory to bypass the validator step for multiple selected students.
  const handleBulkValidationOverride = async () => {
    const office = currentUser?.office;

    // Find the validator assigned to this signatory's office
    const matchingValidator = (validatorsList || []).find(v => {
      const vOffice = normalizeOfficeName(v.office);
      const vDept = (v.dept_code || '').trim().toUpperCase();
      if (vOffice !== currentUserOffice) return false;
      if (currentUserDeptCode && vDept) return vDept === currentUserDeptCode;
      if (!currentUserDeptCode && !vDept) return true;
      return false;
    });

    if (!matchingValidator) {
      return showToast('Could not locate the assigned validator for this office.', 'error');
    }

    const validatorOfficeKey = matchingValidator.office;

    // Filter selected students to only find those that need validation override:
    // - validator has NOT approved yet
    // - student has NOT been cleared yet
    // - student is NOT locked by prerequisite dependencies
    const targetStudents = filtered.filter(s => 
      selectedStudents.includes(s.id) &&
      !isValidatorApproved(s) &&
      getCurrentClearanceStatus(s) !== 'Cleared' &&
      !isStudentLockedForOffice(s)
    );

    if (targetStudents.length === 0) {
      return showToast('No eligible unlocked selected students require validator override.', 'error');
    }

    // Require the signatory's own secret key to confirm identity (verified server-side via RPC)
    const enteredKey = await requestSecretKey({ name: `${targetStudents.length} selected student(s)`, office_clearances: {} }, 'Override');
    if (!enteredKey) return;

    try {
      const overrideTimestamp = new Date().toISOString();
      const targetIds = targetStudents.map(s => s.id);

      const { data, error } = await supabase.rpc('verify_and_override_validation', {
        p_signatory_email: currentUser?.email,
        p_entered_key: enteredKey,
        p_student_ids: targetIds,
        p_validator_office: validatorOfficeKey,
        p_action: 'Override',
        p_effective_office_key: null,
      });

      if (error) throw new Error(error.message);
      if (!data?.success) {
        return showToast(data?.message || 'Incorrect secret key. The override was NOT applied.', 'error');
      }

      const results = targetStudents.map(student => ({
        id: student.id,
        name: student.name || `${student.firstname || ''} ${student.lastname || ''}`.trim(),
        approvals: {
          ...(student.requirement_approvals || {}),
          [validatorOfficeKey]: 'Approved',
          [validatorOfficeKey + '_overridden']: true,
        },
      }));

      // Update local state immediately so UI reflects the changes
      setStudents(prev => prev.map(s => {
        const match = results.find(r => r.id === s.id);
        return match ? { ...s, requirement_approvals: match.approvals } : s;
      }));

      // Log audit trail for each overridden student
      if (logAction) {
        results.forEach(res => {
          logAction(
            currentUser,
            'Validation Override',
            `Signatory "${currentUser?.name || currentUser?.email}" overrode validator approval (Bulk) — Student: ${res.name} (${res.id}) | Office: ${office} | Validator Office: ${validatorOfficeKey} | Overridden at: ${overrideTimestamp}`
          );
        });
      }

      showToast(`Validation overridden successfully for ${results.length} student(s).`);
      setSelectedStudents([]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // ── Revoke Validation Override ──
  // Reverts the validator's approval status back to 'Pending' if it was previously overridden.
  // Also automatically revokes the signatory's clearance if already approved/signed.
  const handleRevokeValidationOverride = async (student) => {
    const office = currentUser?.office;

    // Find the validator assigned to this signatory's office
    const matchingValidator = (validatorsList || []).find(v => {
      const vOffice = normalizeOfficeName(v.office);
      const vDept = (v.dept_code || '').trim().toUpperCase();
      if (vOffice !== currentUserOffice) return false;
      if (currentUserDeptCode && vDept) return vDept === currentUserDeptCode;
      if (!currentUserDeptCode && !vDept) return true;
      return false;
    });

    if (!matchingValidator) {
      return showToast('Could not locate the assigned validator for this office.', 'error');
    }

    const validatorOfficeKey = matchingValidator.office;
    const studentName = student.name || `${student.firstname || ''} ${student.lastname || ''}`.trim();
    const isSigned = getCurrentClearanceStatus(student) === 'Cleared';

    const overridden = isValidatorOverridden(student);
    const actionLabel = overridden ? 'validation override' : 'validator validation';
    const confirmTitle = overridden ? 'Confirm Revoke Validation Override' : 'Confirm Revoke Validator Validation';

    // Confirm intent with the user
    const confirmMessage = isSigned
      ? `Are you sure you want to revoke the ${actionLabel} for ${studentName}? This will also automatically revoke their approved clearance for ${office}.`
      : `Are you sure you want to revoke the ${actionLabel} for ${studentName}?`;

    const confirmed = await showConfirm(
      confirmMessage,
      confirmTitle,
      true
    );
    if (!confirmed) return;

    // Require the signatory's own secret key to confirm identity (verified server-side via RPC)
    const enteredKey = await requestSecretKey(student, 'RevokeOverride');
    if (!enteredKey) return;

    const { data, error } = await supabase.rpc('verify_and_override_validation', {
      p_signatory_email: currentUser?.email,
      p_entered_key: enteredKey,
      p_student_ids: [student.id],
      p_validator_office: validatorOfficeKey,
      p_action: 'Revoke',
      p_effective_office_key: isSigned ? effectiveOfficeKey : null,
    });

    if (error) {
      return showToast(`Failed to revoke override: ${error.message}`, 'error');
    }
    if (!data?.success) {
      return showToast(data?.message || 'Incorrect secret key. The override was NOT revoked.', 'error');
    }

    // Prepare local state patch
    const updatedApprovals = {
      ...(student.requirement_approvals || {}),
      [validatorOfficeKey]: 'Pending',
    };
    delete updatedApprovals[validatorOfficeKey + '_overridden'];

    const updates = { requirement_approvals: updatedApprovals };

    if (isSigned) {
      updates.office_clearances = {
        ...(student.office_clearances || {}),
        [effectiveOfficeKey]: 'Pending',
      };
    }

    // Update local state immediately
    setStudents(prev => prev.map(s =>
      s.id === student.id
        ? { ...s, requirement_approvals: updatedApprovals, office_clearances: updates.office_clearances || s.office_clearances }
        : s
    ));

    showToast(`${overridden ? 'Validation override' : 'Validator validation'} revoked for ${studentName}.`);

    // Log the revocation in audit trail
    const revokeTimestamp = new Date().toISOString();
    if (logAction) {
      logAction(
        currentUser,
        overridden ? 'Revoke Validation Override' : 'Revoke Validator Validation',
        `Signatory "${currentUser?.name || currentUser?.email}" revoked ${overridden ? 'validator override' : 'standard validator validation'} — Student: ${studentName} (${student.id}) | Office: ${office} | Validator Office: ${validatorOfficeKey} | Automatically Revoked Clearance: ${isSigned ? 'Yes' : 'No'} | Revoked at: ${revokeTimestamp}`
      );
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4 mb-6">
        <div>
          <h2 className="font-academic text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Clearance Requests</h2>
          <p className="text-slate-500 dark:text-slate-400">Approve or reject student obligations strictly for {currentUser?.office}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={exportToExcel} className="bg-emerald-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-emerald-700 transition shadow-md flex items-center gap-2 text-sm">
            <DownloadIcon className="w-4 h-4" /> Export Excel
          </button>
          {signingEnabled && (
            <>
              {officeHasValidator && (
                <button
                  onClick={handleApproveAllValidatorReady}
                  disabled={validatorReadyCount === 0}
                  title={validatorReadyCount === 0 ? 'No validator-approved students pending signatory clearance' : undefined}
                  className="bg-emerald-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-emerald-700 transition shadow-md flex items-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-emerald-600"
                >
                  <CheckCircleIcon className="w-4 h-4" /> Approve Validator-Ready ({validatorReadyCount})
                </button>
              )}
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

      {/* Office Locked Banner */}
      {officeDependencies?.[currentUser?.office] && (
        <div className="bg-blue-100 dark:bg-blue-900/30 border-l-4 border-blue-500 text-blue-800 dark:text-blue-300 p-5 rounded-r-2xl shadow-sm text-sm flex flex-col sm:flex-row items-start sm:items-center gap-4 animate-fade-in">
          <LockIcon className="w-6 h-6 shrink-0" />
          <div className="flex-1">
            <span className="font-bold block">Office Workflow Status</span>
            <span className="opacity-90 text-sm">This office requires the following to be cleared first: <strong>{(officeDependencies[currentUser?.office] || []).join(', ')}</strong></span>
          </div>
        </div>
      )}

      {!signingEnabled && (
        <div className="bg-amber-100 dark:bg-amber-900/30 border-l-4 border-amber-500 text-amber-800 dark:text-amber-400 p-5 rounded-r-2xl shadow-sm text-sm font-bold flex flex-col sm:flex-row items-start sm:items-center gap-4 animate-fade-in my-6">
          <AlertTriangleIcon className="w-8 h-8 shrink-0 animate-pulse" />
          <div className="flex flex-col">
            <span className="text-base uppercase tracking-widest font-black leading-none mb-1 text-amber-900 dark:text-amber-300">ATTENTION: Signing Restricted</span>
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
                {['Pending', 'Cleared'].map(f => (
                  <button key={f} onClick={() => toggleFilter(setActiveStatusFilters, activeStatusFilters, f)}
                    className={`px-2.5 py-1 rounded-md text-xs font-black uppercase tracking-wide transition-colors border-2 ${activeStatusFilters.includes(f) ? (f === 'Cleared' ? 'bg-emerald-500 text-white border-emerald-600' : 'bg-amber-500 text-white border-amber-600') : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-slate-300'}`}>
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Year Level</span>
              <div className="flex flex-wrap gap-1.5">
                {(currentUser?.office === 'ROTC/CWTS' ? yearLevels.filter(y => isFirstYearStudent(y)) : yearLevels).map(y => (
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
                  {officeHasValidator && (
                    <button
                      onClick={handleBulkValidationOverride}
                      className="flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold bg-violet-600 text-white shadow-md hover:bg-violet-700 transition flex items-center justify-center gap-2"
                    >
                      <ShieldIcon className="w-5 h-5"/> Override Selected
                    </button>
                  )}
                  <button onClick={() => handleBulkAction('Cleared')} className="flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold bg-emerald-500 text-white shadow-md hover:bg-emerald-600 transition flex items-center justify-center gap-2"><CheckCircleIcon className="w-5 h-5"/> Approve All Selected</button>
                  <button onClick={() => handleBulkAction('Pending')} className="flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold bg-rose-500 text-white shadow-md hover:bg-rose-600 transition flex items-center justify-center gap-2"><XCircleIcon className="w-5 h-5"/> Remove All Approvals</button>
                </>
              ) : (
                <button disabled className="flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed flex items-center justify-center gap-2 shadow-inner"><XCircleIcon className="w-5 h-5"/> Multi-Action Disabled</button>
              )}
            </div>
          </div>
       )}

       <Card>
         <div role="region" aria-label="Signatory Student List" tabIndex={0} className="overflow-x-auto border dark:border-slate-700 rounded-lg">
           <table className="w-full text-left text-sm whitespace-nowrap">
               <thead className="bg-slate-100 dark:bg-slate-900 border-b dark:border-slate-700">
                 <tr>
                   <th scope="col" className="p-4 w-12">
                     <input type="checkbox" aria-label="Select all visible students" className="w-4 h-4 rounded border-slate-300 text-svci-navy focus:ring-svci-navy cursor-pointer" 
                       checked={selectedStudents.length > 0 && selectedStudents.length === Math.min(filtered.length, 20)} 
                       onChange={toggleSelectAll} 
                     />
                   </th>
                   <SortableTh label="ID" sortKey="id" sortConfig={sortConfig} onSort={toggleSort} className="text-slate-600 dark:text-slate-300" />
                   <SortableTh label="Name" sortKey="name" sortConfig={sortConfig} onSort={toggleSort} className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.12)]" />
                   <SortableTh label="Course" sortKey="course" sortConfig={sortConfig} onSort={toggleSort} className="text-slate-600 dark:text-slate-300" />
                   <th scope="col" className="p-4 font-black text-slate-600 dark:text-slate-300">Department</th>
                   <SortableTh label="Year Level" sortKey="year" sortConfig={sortConfig} onSort={toggleSort} className="text-slate-600 dark:text-slate-300" />
                   {officeHasValidator && <th scope="col" className="p-4 font-black text-slate-600 dark:text-slate-300">Validator</th>}
                   <th scope="col" className="p-4 font-black text-slate-600 dark:text-slate-300">Status</th>
                   <th scope="col" className="p-4 font-black text-slate-600 dark:text-slate-300 text-center">Action</th>
                 </tr>
               </thead>
              <tbody className="text-slate-700 dark:text-slate-300">
                {paginatedStudents.map(s => (
                  <tr key={s.id} className={`border-b dark:border-slate-700 transition ${selectedStudents.includes(s.id) ? 'bg-blue-50/50 dark:bg-blue-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                    <td className="p-4">
                      <input type="checkbox" className="w-4 h-4 rounded border-slate-300 text-svci-navy focus:ring-svci-navy cursor-pointer" 
                        checked={selectedStudents.includes(s.id)} 
                        onChange={() => toggleSelection(s.id)} 
                      />
                    </td>
                    <td className="p-4 font-bold text-slate-900 dark:text-white">{s.id}</td>
                    <td className="p-4 font-bold text-slate-900 dark:text-white sticky left-0 z-10 bg-white dark:bg-slate-900 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">
                      {s.name}
                    </td>
                    <td className="p-4">
                      <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-1 rounded text-xs font-black">{s.course}</span>
                    </td>
                    <td className="p-4 text-slate-600 dark:text-slate-400">{resolveStudentDeptCode(s, departments) || '—'}</td>
                    <td className="p-4 text-slate-500 text-xs font-bold">{s.yearLevel || 'N/A'}</td>
                    {officeHasValidator && <td className="p-4">{(() => {
                      const overridden = isValidatorOverridden(s);
                      const approved = isValidatorApproved(s);
                      if (overridden) {
                        return (
                          <span className="px-2 py-1 rounded text-xs font-black uppercase inline-flex items-center gap-1 bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400 border border-violet-200 dark:border-violet-800/50">
                            <ShieldIcon className="w-3 h-3" />
                            Overridden
                          </span>
                        );
                      }
                      return (
                        <span className={`px-2 py-1 rounded text-xs font-black uppercase inline-flex items-center gap-1 ${approved ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50'}`}>
                          {approved ? <CheckCircleIcon className="w-3 h-3" /> : <AlertTriangleIcon className="w-3 h-3" />}
                          {approved ? 'Approved' : 'Pending'}
                        </span>
                      );
                    })()}</td>}
                    <td className="p-4">{(() => {
                      const isSigned = getCurrentClearanceStatus(s) === 'Cleared';
                       return (
                         <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-black uppercase ${isSigned ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                           {isSigned ? <CheckCircleIcon className="w-3 h-3" /> : <ClockIcon className="w-3 h-3" />}
                           {isSigned ? 'Signed' : 'Pending'}
                         </span>
                       );
                    })()}</td>
                    <td className="p-4">
                      <div className="flex items-center justify-center">{(() => {
                        const isSigned = getCurrentClearanceStatus(s) === 'Cleared';
                        const validatorApproved = isValidatorApproved(s);
                        const lockedByDeps = !isSigned && isStudentLockedForOffice(s);
                        const overridden = isValidatorOverridden(s);
                        if (!signingEnabled) {
                          return (
                            <button
                              disabled
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed border border-slate-200 dark:border-slate-700"
                            >
                              <LockIcon className="w-3.5 h-3.5 shrink-0" />
                              Disabled
                            </button>
                          );
                        }
                        if (lockedByDeps) {
                          return (
                            <span
                              title={`Requires: ${getOfficeDependencyList(currentUser?.office, s.yearLevel || s.year_level).join(', ')}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                            >
                              <LockIcon className="w-3.5 h-3.5 shrink-0" />
                              Locked
                            </span>
                          );
                        }
                        if (officeHasValidator && !validatorApproved && !isSigned) {
                          return (
                            <div className="flex flex-row flex-wrap items-center justify-center gap-1.5">
                              <button
                                id={`validation-override-${s.id}`}
                                onClick={() => handleValidationOverride(s)}
                                title="Override validator approval (use when validator is unavailable)"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20 hover:bg-violet-500/20 dark:hover:bg-violet-500/25 transition"
                              >
                                <ShieldIcon className="w-3.5 h-3.5 shrink-0" />
                                Override
                              </button>
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0" />
                                Await Validator
                              </span>
                            </div>
                          );
                        }
                        if (officeHasValidator && validatorApproved) {
                          return (
                            <div className="flex flex-row flex-wrap items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleRevokeValidationOverride(s)}
                                title={overridden ? "Revoke validation override (will also remove clearance approval if signed)" : "Revoke validator approval (will also remove clearance approval if signed)"}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 dark:hover:bg-amber-500/25 transition"
                              >
                                <XCircleIcon className="w-3.5 h-3.5 shrink-0" />
                                {overridden ? 'Revoke Override' : 'Revoke Validation'}
                              </button>
                              {isSigned ? (
                                <button
                                  onClick={() => toggleClearance(s)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 dark:hover:bg-rose-500/25 transition"
                                >
                                  <XCircleIcon className="w-3.5 h-3.5 shrink-0" />
                                  Remove
                                </button>
                              ) : (
                                <button
                                  onClick={() => toggleClearance(s)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/25 transition"
                                >
                                  <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
                                  Approve
                                </button>
                              )}
                            </div>
                          );
                        }
                        return isSigned ? (
                          <button
                            onClick={() => toggleClearance(s)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 dark:hover:bg-rose-500/25 transition"
                          >
                            <XCircleIcon className="w-3.5 h-3.5 shrink-0" />
                            Remove
                          </button>
                        ) : (
                          <button
                            onClick={() => toggleClearance(s)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/25 transition"
                          >
                            <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
                            Approve
                          </button>
                        );
                      })()}</div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (<tr><td colSpan={officeHasValidator ? 9 : 8} className="p-8 text-center"><div className="flex flex-col items-center gap-3 text-slate-500"><div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500"><StudentsIcon className="w-7 h-7" /></div><p className="font-bold text-slate-700 dark:text-slate-200">No students found</p>{isDeptSpecific && userDeptCode ? <p className="text-sm">No registered students matched department <span className="font-black text-indigo-600 dark:text-indigo-400">{currentUser?.dept_code}</span>. Make sure students are registered and assigned to the correct department.</p> : <p className="text-sm">No students match your current filters.</p>}</div></td></tr>)}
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
      title="Secret Key Required"
      subtitle="Enter your secret key to continue"
      targetLabel={
        keyModalState?.action === 'Pending'
          ? 'Remove Clearance For'
          : keyModalState?.action === 'Override'
          ? 'Override Validation For'
          : keyModalState?.action === 'RevokeOverride'
          ? 'Revoke Validation For'
          : 'Approve Clearance For'
      }
      targetTitle={keyModalState?.student?.name || `${keyModalState?.student?.firstname || ''} ${keyModalState?.student?.lastname || ''}`.trim()}
      targetInitials={`${keyModalState?.student?.firstname?.[0] || keyModalState?.student?.name?.[0] || '?'}${keyModalState?.student?.lastname?.[0] || ''}`}
      keyInput={keyInput}
      onKeyInputChange={setKeyInput}
      showSecretKey={showSecretKey}
      onShowSecretKey={() => setShowSecretKey(true)}
      onHideSecretKey={() => setShowSecretKey(false)}
      onCancel={() => { const s = keyModalState; setKeyModalState(null); setShowSecretKey(false); s?.resolve(false); }}
      onConfirm={handleKeySubmit}
    />

    </div>
  );
};

export default SignatoryStudentsPage;



