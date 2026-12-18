import React, { useState, useContext, useRef, useMemo, useEffect } from 'react';
import { AppContext, normalizeEligibleList } from '../../context/AppContext';
import { supabase } from '../../supabaseClient';
import { UsersIcon, UploadIcon, Trash2Icon, PlusIcon, SearchIcon, ShieldIcon, CheckCircleIcon, EditIcon, SaveIcon, XIcon } from '../../icons';
import * as XLSX from 'xlsx';
import { Card, ModalPortal } from '../../components/Navigation';
import { TablePagination } from '../../components/TablePagination';
import { Skeleton } from '../../components/Skeleton';

const formatDbError = (error, action = 'save') => {
  if (!error) return `Failed to ${action} student.`;
  if (error.code === '42501' || /row-level security/i.test(error.message || '')) {
    return 'Database permissions blocked this action. Run fix_eligible_students_rls.sql in the Supabase SQL Editor.';
  }
  return error.message || `Failed to ${action} student.`;
};

const EligibleStudentsPage = () => {
  const {
    eligibleStudents,
    setEligibleStudents,
    students,
    showToast,
    showConfirm,
    logAction,
    currentUser,
    isInitialized,
    refreshEligibleStudents,
  } = useContext(AppContext);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;
  const fileInputRef = useRef(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formState, setFormState] = useState({ school_id: '', firstname: '', lastname: '' });
  const [isProcessing, setIsProcessing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchHint, setFetchHint] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setFetchHint(null);
      const refresh = typeof refreshEligibleStudents === 'function'
        ? refreshEligibleStudents
        : async () => {
            const { data, error } = await supabase.from('eligible_students').select('*');
            if (error) return { data: [], error };
            const normalized = normalizeEligibleList(data);
            if (typeof setEligibleStudents === 'function') setEligibleStudents(normalized);
            return { data: normalized, error: null };
          };

      const { data, error } = await refresh();
      if (cancelled) return;

      if (error) {
        setFetchHint(formatDbError(error, 'load'));
      } else if ((data?.length ?? 0) === 0) {
        setFetchHint(
          'No registry rows returned. If data exists in Supabase, run fix_eligible_students_rls.sql in the SQL Editor.'
        );
      }
      setIsLoading(false);
    };

    if (isInitialized) load();
    else setIsLoading(false);

    return () => { cancelled = true; };
  }, [isInitialized, refreshEligibleStudents, setEligibleStudents]);

  const registeredIds = useMemo(
    () => new Set(Array.isArray(students) ? students.map(s => s.id) : []),
    [students]
  );

  const filtered = useMemo(() => {
    const list = Array.isArray(eligibleStudents) ? eligibleStudents : [];
    const sorted = [...list].sort((a, b) => (a.lastname || '').localeCompare(b.lastname || ''));
    const search = searchTerm.toLowerCase().trim();

    return sorted.filter(s => {
      if (!s || typeof s !== 'object') return false;
      if (statusFilter === 'registered' && !registeredIds.has(s.school_id)) return false;
      if (statusFilter === 'not-registered' && registeredIds.has(s.school_id)) return false;
      if (search) {
        const idStr = String(s.school_id || '').toLowerCase();
        const firstStr = String(s.firstname || '').toLowerCase();
        const lastStr = String(s.lastname || '').toLowerCase();
        if (!idStr.includes(search) && !firstStr.includes(search) && !lastStr.includes(search)) return false;
      }
      return true;
    });
  }, [eligibleStudents, registeredIds, searchTerm, statusFilter]);

  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedList = filtered.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);
  const startIndex = totalFiltered === 0 ? 0 : (safePage - 1) * itemsPerPage + 1;
  const endIndex = Math.min(safePage * itemsPerPage, totalFiltered);

  const totalAuthorized = Array.isArray(eligibleStudents) ? eligibleStudents.length : 0;
  const signedUpCount = Array.isArray(eligibleStudents)
    ? eligibleStudents.filter(e => registeredIds.has(e.school_id)).length
    : 0;

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
    setSelectedIds(new Set());
  };

  const handleStatusFilter = (val) => {
    setStatusFilter(val);
    setCurrentPage(1);
    setSelectedIds(new Set());
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    const reader = new FileReader();

    reader.onload = async (evt) => {
      try {
        const data = evt.target.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const parsedData = XLSX.utils.sheet_to_json(sheet);

        const dedupMap = new Map();
        parsedData.forEach(row => {
          if (!row || typeof row !== 'object') return;
          const keys = Object.keys(row);
          const getIdKey = keys.find(k => k.toLowerCase().includes('id'));
          const getFirstKey = keys.find(k => k.toLowerCase().includes('first'));
          const getLastKey = keys.find(k => k.toLowerCase().includes('last'));
          if (getIdKey && getFirstKey && getLastKey) {
            const id = String(row[getIdKey]).trim();
            const first = String(row[getFirstKey]).trim();
            const last = String(row[getLastKey]).trim();
            if (id && first && last) {
              dedupMap.set(id, { school_id: id, firstname: first, lastname: last });
            }
          }
        });
        const validRows = Array.from(dedupMap.values());

        if (validRows.length === 0) {
          showToast("No valid rows found. Columns must include ID, First Name, and Last Name.", "error");
          return;
        }

        const { error } = await supabase.from('eligible_students').upsert(validRows, { onConflict: 'school_id' });
        if (error) throw error;

        if (typeof setEligibleStudents === 'function') {
          setEligibleStudents(prev => {
            const prevArray = Array.isArray(prev) ? prev : [];
            const newArray = [...prevArray];
            validRows.forEach(vr => {
              const idx = newArray.findIndex(e => e.school_id === vr.school_id);
              if (idx > -1) newArray[idx] = vr;
              else newArray.push(vr);
            });
            return newArray;
          });
        }
        setFetchHint(null);

        if (typeof logAction === 'function' && currentUser) {
          logAction(currentUser, 'Uploaded Eligible Students', `Imported ${validRows.length} students via Excel.`);
        }
        showToast(`Successfully imported ${validRows.length} eligible students!`);
      } catch (error) {
        console.error('Upload error:', error);
        showToast(formatDbError(error, 'import'), 'error');
      } finally {
        setIsProcessing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      showToast('Failed to read the selected file.', 'error');
    };
    reader.readAsBinaryString(file);
  };

  const handleSaveStudent = async () => {
    const { school_id, firstname, lastname } = formState;
    if (!school_id.trim() || !firstname.trim() || !lastname.trim()) {
      showToast('All fields are required.', 'error');
      return;
    }

    try {
      const trimmedId = school_id.trim();
      const existingList = Array.isArray(eligibleStudents) ? eligibleStudents : [];
      if (!editingId && existingList.some(e => (e.school_id || '').toLowerCase() === trimmedId.toLowerCase())) {
        showToast(`School ID '${trimmedId}' is already in the registry.`, 'error');
        return;
      }

      if (editingId && editingId !== trimmedId) {
        const { error: delErr } = await supabase.from('eligible_students').delete().eq('school_id', editingId);
        if (delErr) throw delErr;
        if (typeof setEligibleStudents === 'function') {
          setEligibleStudents(prev => Array.isArray(prev) ? prev.filter(e => e.school_id !== editingId) : []);
        }
      }

      const newStudent = {
        school_id: trimmedId,
        firstname: firstname.trim(),
        lastname: lastname.trim(),
      };

      const { error } = await supabase.from('eligible_students').upsert(newStudent, { onConflict: 'school_id' });
      if (error) throw error;

      if (typeof setEligibleStudents === 'function') {
        setEligibleStudents(prev => {
          const arr = Array.isArray(prev) ? prev : [];
          const exists = arr.findIndex(e => e.school_id === newStudent.school_id);
          if (exists > -1) {
            const copy = [...arr];
            copy[exists] = newStudent;
            return copy;
          }
          return [...arr, newStudent];
        });
      }
      setFetchHint(null);
      showToast(`Student ${editingId ? 'updated' : 'added'} successfully.`);
      setShowAddModal(false);
    } catch (err) {
      showToast(formatDbError(err, 'save'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!id || typeof showConfirm !== 'function') return;
    const confirmed = await showConfirm(
      `Remove ${id} from the authorized signup list?`,
      'Remove Student',
      false
    );
    if (!confirmed) return;

    try {
      const { error } = await supabase.from('eligible_students').delete().eq('school_id', id);
      if (error) throw error;
      if (typeof setEligibleStudents === 'function') {
        setEligibleStudents(prev => Array.isArray(prev) ? prev.filter(e => e.school_id !== id) : []);
      }
      showToast('Student removed from registry.');
    } catch (err) {
      showToast(formatDbError(err, 'delete'), 'error');
    }
  };

  const handleDeleteAll = async () => {
    if (typeof showConfirm !== 'function') return;
    const confirmed = await showConfirm(
      'This removes ALL authorized students. Existing accounts stay, but new signups will be blocked until you upload a new list. Continue?',
      'Clear Entire Registry',
      true
    );
    if (!confirmed) return;

    try {
      const { error } = await supabase.from('eligible_students').delete().neq('school_id', '0');
      if (error) throw error;
      if (typeof setEligibleStudents === 'function') setEligibleStudents([]);
      if (typeof logAction === 'function' && currentUser) {
        logAction(currentUser, 'Cleared Eligible List', 'Admin deleted all students from the registry.');
      }
      showToast('Registry cleared successfully.');
    } catch (err) {
      showToast(formatDbError(err, 'clear'), 'error');
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0 || typeof showConfirm !== 'function') return;
    const confirmed = await showConfirm(
      `Remove ${selectedIds.size} selected student(s) from the registry?`,
      'Remove Selected',
      false
    );
    if (!confirmed) return;

    try {
      const idsToDelete = Array.from(selectedIds);
      const deletedSet = new Set();
      let hasError = false;
      for (let i = 0; i < idsToDelete.length; i += 100) {
        const chunk = idsToDelete.slice(i, i + 100);
        const { error } = await supabase.from('eligible_students').delete().in('school_id', chunk);
        if (error) hasError = true;
        else chunk.forEach(id => deletedSet.add(id));
      }

      if (hasError) showToast(`Completed with some errors (${deletedSet.size}/${idsToDelete.length} removed).`, 'error');
      else {
        showToast(`Removed ${deletedSet.size} student(s).`);
        if (typeof logAction === 'function' && currentUser) {
          logAction(currentUser, 'Bulk Deleted Eligible Students', `Admin removed ${deletedSet.size} students from the registry.`);
        }
      }
      if (deletedSet.size > 0 && typeof setEligibleStudents === 'function') {
        setEligibleStudents(prev => Array.isArray(prev) ? prev.filter(e => !deletedSet.has(e.school_id)) : []);
      }
      setSelectedIds(prev => {
        const next = new Set(prev);
        deletedSet.forEach(id => next.delete(id));
        return next;
      });
    } catch (err) {
      showToast(formatDbError(err, 'delete'), 'error');
    }
  };

  const toggleSelection = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllOnPage = () => {
    const pageIds = paginatedList.map(s => s.school_id).filter(Boolean);
    const allSelected = pageIds.length > 0 && pageIds.every(id => selectedIds.has(id));
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (allSelected) pageIds.forEach(id => next.delete(id));
      else pageIds.forEach(id => next.add(id));
      return next;
    });
  };

  const handleOpenAdd = () => {
    setFormState({ school_id: '', firstname: '', lastname: '' });
    setEditingId(null);
    setShowAddModal(true);
  };

  const handleEdit = (student) => {
    if (!student) return;
    setFormState({
      school_id: student.school_id || '',
      firstname: student.firstname || '',
      lastname: student.lastname || '',
    });
    setEditingId(student.school_id || null);
    setShowAddModal(true);
  };

  const filterTabs = [
    { key: 'all', label: 'All', activeClass: 'bg-[#092B9C] text-white shadow-sm' },
    { key: 'registered', label: 'Registered', activeClass: 'bg-emerald-600 text-white shadow-sm' },
    { key: 'not-registered', label: 'Pending signup', activeClass: 'bg-slate-600 text-white shadow-sm' },
  ];

  return (
    <div className="space-y-8 pb-8 animate-fade-in">
      <div className="flex flex-col lg:flex-row justify-between items-start gap-6">
        <div>
          <h2 className="text-3xl font-black text-slate-800 dark:text-white flex items-center gap-3">
            <span className="p-2.5 rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400">
              <ShieldIcon className="w-7 h-7" />
            </span>
            Student Registry
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mt-2 max-w-xl">
            Master list of school IDs allowed to create accounts. Names must match at signup.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full lg:w-auto">
          <input
            type="file"
            accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
            className="hidden"
            ref={fileInputRef}
            onChange={handleFileUpload}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 px-5 py-3 bg-[#092B9C] text-white rounded-2xl font-bold hover:bg-blue-800 disabled:opacity-50 transition shadow-sm"
          >
            <UploadIcon className="w-4 h-4" />
            {isProcessing ? 'Importing…' : 'Import Excel'}
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex items-center justify-center gap-2 px-5 py-3 bg-emerald-600 text-white rounded-2xl font-bold hover:bg-emerald-700 transition shadow-sm"
          >
            <PlusIcon className="w-4 h-4" /> Add Manual
          </button>
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="flex items-center justify-center gap-2 px-5 py-3 bg-rose-600 text-white rounded-2xl font-bold hover:bg-rose-700 transition"
            >
              <Trash2Icon className="w-4 h-4" /> Delete ({selectedIds.size})
            </button>
          )}
          {totalAuthorized > 0 && (
            <button
              type="button"
              onClick={handleDeleteAll}
              className="flex items-center justify-center gap-2 px-5 py-3 border-2 border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 rounded-2xl font-bold hover:bg-rose-50 dark:hover:bg-rose-900/20 transition"
            >
              <Trash2Icon className="w-4 h-4" /> Clear All
            </button>
          )}
        </div>
      </div>

      {fetchHint && totalAuthorized === 0 && !isLoading && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/20 px-5 py-4 text-sm text-amber-900 dark:text-amber-200">
          <p className="font-bold">Registry could not be loaded</p>
          <p className="mt-1 opacity-90">{fetchHint}</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total authorized', value: totalAuthorized, sub: 'Ready for signup', color: 'indigo' },
          { label: 'Filtered results', value: totalFiltered, sub: 'Current search & filters', color: 'emerald' },
          { label: 'Signed up', value: signedUpCount, sub: `of ${totalAuthorized.toLocaleString()} in registry`, color: 'blue', suffix: true },
        ].map(({ label, value, sub, color }) => (
          <Card key={label} className="!p-5 border-l-4" style={{ borderLeftColor: color === 'indigo' ? '#6366f1' : color === 'emerald' ? '#10b981' : '#3b82f6' }}>
            {isLoading ? (
              <>
                <Skeleton className="h-3 w-28 mb-3" />
                <Skeleton className="h-10 w-20 mb-2" />
                <Skeleton className="h-3 w-36" />
              </>
            ) : (
              <>
                <p className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{label}</p>
                <p className="text-3xl font-black text-slate-800 dark:text-white mt-1 tabular-nums">
                  {value.toLocaleString()}
                </p>
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2 flex items-center gap-1">
                  <CheckCircleIcon className="w-3 h-3 shrink-0" /> {sub}
                </p>
              </>
            )}
          </Card>
        ))}
      </div>

      <Card className="!p-0 overflow-hidden">
        <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row gap-4 justify-between items-stretch lg:items-center">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <SearchIcon className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by ID or name…"
                value={searchTerm}
                onChange={handleSearchChange}
                className="w-full pl-12 pr-4 py-3 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 dark:text-white font-medium focus:outline-none focus:border-[#092B9C] transition"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl shrink-0">
              {filterTabs.map(({ key, label, activeClass }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleStatusFilter(key)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    statusFilter === key ? activeClass : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-sm font-bold text-slate-500 dark:text-slate-400 shrink-0">
            {isLoading ? 'Loading…' : `${totalFiltered.toLocaleString()} student${totalFiltered !== 1 ? 's' : ''}`}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="p-4 w-12 text-center">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded border-slate-300 text-[#092B9C] focus:ring-[#092B9C] cursor-pointer"
                    checked={paginatedList.length > 0 && paginatedList.every(s => selectedIds.has(s.school_id))}
                    onChange={toggleAllOnPage}
                    disabled={isLoading || paginatedList.length === 0}
                    title="Select all on this page"
                  />
                </th>
                <th className="p-4 font-black">School ID</th>
                <th className="p-4 font-black">First name</th>
                <th className="p-4 font-black">Last name</th>
                <th className="p-4 font-black text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="text-slate-700 dark:text-slate-300 divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td className="p-4"><Skeleton className="h-4 w-4 mx-auto rounded" /></td>
                    <td className="p-4" colSpan={4}><Skeleton className="h-4 w-full max-w-xs" /></td>
                  </tr>
                ))
              ) : paginatedList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-16 text-center">
                    <UsersIcon className="w-14 h-14 mx-auto mb-4 text-slate-300 dark:text-slate-600" />
                    <p className="font-bold text-slate-600 dark:text-slate-300">No students in this view</p>
                    <p className="text-sm text-slate-500 mt-2 max-w-sm mx-auto">
                      Import an Excel file or use Add Manual to authorize signups.
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-[#092B9C] text-white rounded-xl font-bold text-sm hover:bg-blue-800 transition"
                    >
                      <PlusIcon className="w-4 h-4" /> Add first student
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedList.map((student, idx) => {
                  const isRegistered = registeredIds.has(student.school_id);
                  const fullName = [student.firstname, student.lastname].filter(Boolean).join(' ') || '—';
                  return (
                    <tr
                      key={`${student.school_id}-${idx}`}
                      className={`transition-colors ${
                        selectedIds.has(student.school_id)
                          ? 'bg-indigo-50/60 dark:bg-indigo-900/15'
                          : isRegistered
                          ? 'bg-emerald-50/40 dark:bg-emerald-900/10'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="p-4 text-center">
                        <input
                          type="checkbox"
                          className="w-4 h-4 rounded border-slate-300 text-[#092B9C] focus:ring-[#092B9C] cursor-pointer"
                          checked={selectedIds.has(student.school_id)}
                          onChange={() => toggleSelection(student.school_id)}
                        />
                      </td>
                      <td className="p-4">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="font-mono font-bold text-slate-800 dark:text-white">{student.school_id}</span>
                          {isRegistered && (
                            <span className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wide bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                              <CheckCircleIcon className="w-3 h-3" /> Registered
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-400 sm:hidden mt-0.5 block">{fullName}</span>
                      </td>
                      <td className="p-4 font-medium">{student.firstname || '—'}</td>
                      <td className="p-4 font-medium">{student.lastname || '—'}</td>
                      <td className="p-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleEdit(student)}
                            className="p-2.5 text-[#092B9C] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition"
                            title="Edit"
                          >
                            <EditIcon className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(student.school_id)}
                            className="p-2.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-xl transition"
                            title="Remove"
                          >
                            <Trash2Icon className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-6 md:px-8 pb-6">
          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalFiltered}
            startIndex={startIndex}
            endIndex={endIndex}
            onPageChange={setCurrentPage}
          />
        </div>
      </Card>

      {showAddModal && (
        <ModalPortal>
          <div
            className="flex items-start sm:items-center justify-center p-4 py-8 animate-fade-in bg-black/35 dark:bg-black/55 overflow-y-auto"
            style={{ position: 'fixed', inset: 0 }}
            onClick={() => setShowAddModal(false)}
            role="presentation"
          >
            <div
              className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-[2rem] shadow-[0_30px_60px_rgba(0,0,0,0.15)] border border-slate-200/60 dark:border-slate-800/60 my-auto"
              onClick={e => e.stopPropagation()}
              role="dialog"
              aria-labelledby="eligible-modal-title"
            >
              <div className="flex items-start justify-between gap-4 p-8 pb-0">
                <div>
                  <h2 id="eligible-modal-title" className="text-2xl font-black text-slate-800 dark:text-white">
                    {editingId ? 'Edit registry entry' : 'Add to registry'}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {editingId
                      ? 'Update authorized ID and legal name for signup verification.'
                      : 'Students must match this ID and name exactly when signing up.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 transition shrink-0"
                  aria-label="Close"
                >
                  <XIcon className="w-5 h-5" />
                </button>
              </div>

              <div className="p-8 space-y-5">
                <div>
                  <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-2">
                    School ID
                  </label>
                  <input
                    type="text"
                    value={formState.school_id}
                    onChange={e => setFormState({ ...formState, school_id: e.target.value })}
                    disabled={!!editingId}
                    className="w-full p-4 border-2 border-slate-200 dark:border-slate-700 rounded-2xl bg-slate-50 dark:bg-slate-800 dark:text-white font-mono font-bold focus:outline-none focus:border-[#092B9C] disabled:opacity-60"
                    placeholder="e.g. 2024-001"
                  />
                  {editingId && (
                    <p className="text-xs text-slate-400 mt-2">ID cannot be changed when editing. Delete and re-add to use a new ID.</p>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-2">
                      First name
                    </label>
                    <input
                      type="text"
                      value={formState.firstname}
                      onChange={e => setFormState({ ...formState, firstname: e.target.value })}
                      className="w-full p-4 border-2 border-slate-200 dark:border-slate-700 rounded-2xl bg-slate-50 dark:bg-slate-800 dark:text-white font-medium focus:outline-none focus:border-[#092B9C]"
                      placeholder="Juan"
                      autoComplete="given-name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-2">
                      Last name
                    </label>
                    <input
                      type="text"
                      value={formState.lastname}
                      onChange={e => setFormState({ ...formState, lastname: e.target.value })}
                      className="w-full p-4 border-2 border-slate-200 dark:border-slate-700 rounded-2xl bg-slate-50 dark:bg-slate-800 dark:text-white font-medium focus:outline-none focus:border-[#092B9C]"
                      placeholder="Dela Cruz"
                      autoComplete="family-name"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-3 p-8 pt-0">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-4 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveStudent}
                  className="flex-1 py-4 bg-[#092B9C] text-white font-bold rounded-2xl hover:bg-blue-800 transition shadow-md flex items-center justify-center gap-2"
                >
                  <SaveIcon className="w-4 h-4" />
                  {editingId ? 'Save changes' : 'Add student'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default EligibleStudentsPage;
