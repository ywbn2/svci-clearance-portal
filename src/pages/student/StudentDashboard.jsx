import React, { useContext, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircleIcon, AlertTriangleIcon, FileCheckIcon, LockIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card, FormModal, modalLabelClass } from '../../components/Navigation';
import { getScopedOfficeName, getDepartmentForCourse, resolveStudentDeptCode, isOfficeClearedForStudent } from '../../utils/helpers';
import { generateClearancePDF } from '../../utils/pdfGenerator';

const StudentDashboardPage = () => {
  const { currentUser, offices, officeCategories, requirements, students, departments, signatories, officeDependencies, isOfficeLocked, getOfficeDependencyList, showToast } = useContext(AppContext);
  const student = students.find(s => s.id === currentUser?.id) || currentUser;
  const clearances = student?.office_clearances || {};

  const studentShortCode = useMemo(
    () => resolveStudentDeptCode(student, departments),
    [student, departments]
  );

  const checkCleared = (o) => isOfficeClearedForStudent(clearances, o, studentShortCode);

  const studentDept = useMemo(() => (
    getDepartmentForCourse(student?.course, departments)
      || departments.find(d => (d.code || '').toLowerCase() === (student?.department || '').toLowerCase())
      || departments.find(d => (d.name || '').toLowerCase() === (student?.dept || '').toLowerCase())
  ), [student?.course, student?.department, student?.dept, departments]);

  const studentDeptName = studentDept?.code || student?.department || student?.dept || '—';
  const studentYearLevel = student?.yearLevel || '—';

  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    showToast('Generating your clearance PDF...');
    try {
      await generateClearancePDF(student, studentDeptName, studentYearLevel, clearances, effectiveOffices, studentShortCode);
      showToast('Clearance PDF downloaded successfully!');
    } catch (err) {
      console.error(err);
      showToast('Failed to generate PDF: ' + err.message, 'error');
    } finally {
      setIsDownloading(false);
    }
  };


  // Locked office detail modal
  const [lockedModal, setLockedModal] = useState(null); // { office: string, dependencies: [], pendingCount: number }
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'all';
  const setActiveTab = (tab) => {
    if (tab === 'all') setSearchParams({}, { replace: true });
    else setSearchParams({ tab }, { replace: true });
  };

  // Determine the student's dept identifiers for matching
  const studentDeptCode = studentShortCode.trim().toLowerCase();
  const studentDeptNameRaw = (student?.dept || '').trim().toLowerCase();

  // Helper: does a given dept_code belong to this student's department?
  const isStudentDept = (deptCode) => {
    if (!deptCode) return false;
    const code = (deptCode || '').trim().toLowerCase();
    if (studentDeptCode && studentDeptCode === code) return true;
    const deptFullName = (departments.find(d => (d.code || '').toLowerCase() === code)?.name || '').trim().toLowerCase();
    return (studentDeptNameRaw !== '' && studentDeptNameRaw === deptFullName) || (studentDeptNameRaw !== '' && studentDeptNameRaw === code);
  };

  const { deptScopedOffices, effectiveOffices, signedCount, allCleared, schoolOffices, ssgOffices } = useMemo(() => {
    const scopedOffices = [
      ...new Set(
        (signatories || [])
          .filter(s => isStudentDept(s.dept_code))
          .map(s => s.office)
          .filter(Boolean)
      )
    ].filter(o => !offices.includes(o));

    let effective = [...offices, ...scopedOffices];
    const isFirstYear = (student?.yearLevel || '').trim().toLowerCase().includes('1st') || (student?.yearLevel || '').trim() === '1';
    if (!isFirstYear) {
      effective = effective.filter(o => o !== 'ROTC/CWTS');
    }
    const signed = effective.filter(o => checkCleared(o)).length;
    const allClear = signed === effective.length && effective.length > 0;

    const getCategory = (o) => officeCategories[o] || (scopedOffices.includes(o) ? 'School Clearance' : 'School Clearance');

    // Fixed Sort: Pure alphabetical order.
    // This ensures cards NEVER jump around when they become unlocked or cleared.
    const fixedSort = (a, b) => a.localeCompare(b);

    const sortedEffective = [...effective].sort(fixedSort);
    const schoolOff = sortedEffective.filter(o => getCategory(o) !== 'SSG Clearance');
    const ssgOff = sortedEffective.filter(o => getCategory(o) === 'SSG Clearance');
    
    // Concat school clearances then SSG clearances, both already sorted A-Z
    const groupedAndSortedEffective = [...schoolOff, ...ssgOff];

    return { deptScopedOffices: scopedOffices, effectiveOffices: groupedAndSortedEffective, signedCount: signed, allCleared: allClear, schoolOffices: schoolOff, ssgOffices: ssgOff };
  }, [offices, signatories, studentDeptCode, studentDeptNameRaw, departments, officeCategories, clearances]);

  const getCategory = (o) => officeCategories[o] || (deptScopedOffices.includes(o) ? 'School Clearance' : 'School Clearance');

  const tabCounts = useMemo(() => {
    let action = 0;
    let locked = 0;
    let signed = 0;
    effectiveOffices.forEach(o => {
      if (checkCleared(o)) signed++;
      else if (isOfficeLocked(o, clearances, studentShortCode)) locked++;
      else action++;
    });
    return { all: effectiveOffices.length, action, locked, signed };
  }, [effectiveOffices, clearances, studentShortCode, isOfficeLocked]);

  const displayedOffices = useMemo(() => {
    if (activeTab === 'action') return effectiveOffices.filter(o => !checkCleared(o) && !isOfficeLocked(o, clearances, studentShortCode));
    if (activeTab === 'locked') return effectiveOffices.filter(o => !checkCleared(o) && isOfficeLocked(o, clearances, studentShortCode));
    if (activeTab === 'signed') return effectiveOffices.filter(o => checkCleared(o));
    return effectiveOffices;
  }, [activeTab, effectiveOffices, clearances, studentShortCode, isOfficeLocked]);

  const progressPct = effectiveOffices.length > 0 ? Math.round((signedCount / effectiveOffices.length) * 100) : 0;

  const renderOfficeCard = (office) => {
    const cleared = checkCleared(office);

    // ── Dependency lock check ──
    const locked = !cleared && isOfficeLocked(office, clearances, studentShortCode);
    const allDependencies = locked
      ? getOfficeDependencyList(office, student?.yearLevel).map(dep => ({
          name: getScopedOfficeName(dep, studentShortCode),
          cleared: checkCleared(dep)
        }))
      : [];
    const pendingCount = locked ? allDependencies.filter(d => !d.cleared).length : 0;

    const officeReqs = requirements.filter(r => {
      if (r.office !== office) return false;
      if (!r.dept_code) return true;
      return isStudentDept(r.dept_code);
    });

    const displayOffice = getScopedOfficeName(office, studentShortCode);

    // ── Card style ──
    const cardStyle = cleared
      ? 'border-emerald-200 bg-white dark:bg-slate-900 dark:border-emerald-900/60'
      : locked
        ? 'border-slate-200 bg-slate-50/90 dark:bg-slate-900/60 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700'
        : 'border-slate-200 bg-white dark:bg-slate-900 dark:border-slate-800 hover:border-svci-navy/40 dark:hover:border-blue-500/40';

    const iconStyle = cleared
      ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50'
      : locked
        ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700'
        : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/40';

    const openLockedDetails = () => setLockedModal({ office: displayOffice, dependencies: allDependencies, pendingCount });

    return (
      <div
        key={office}
        role={locked ? 'button' : undefined}
        tabIndex={locked ? 0 : undefined}
        onKeyDown={locked ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLockedDetails(); } } : undefined}
        className={`rounded-2xl border p-5 transition-colors duration-150 overflow-hidden shadow-card dark:shadow-none ${cardStyle}`}
        onClick={locked ? openLockedDetails : undefined}
        title={locked ? 'View prerequisite offices' : undefined}
      >
        {/* Office header */}
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4 min-w-0">
          <div className="flex items-center gap-3 min-w-[140px] flex-1">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-base font-bold shrink-0 ${iconStyle}`}>
              {locked ? <LockIcon className="w-4 h-4" /> : displayOffice.charAt(0)}
            </div>
            <div className="min-w-0">
              <h3 className={`font-semibold text-sm leading-snug break-words ${locked ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                {displayOffice}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {locked
                  ? `Requires ${pendingCount} office${pendingCount === 1 ? '' : 's'} first`
                  : `${officeReqs.length} requirement${officeReqs.length !== 1 ? 's' : ''}`}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-1 items-end shrink-0 ml-2">
            {locked ? (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700 flex items-center gap-1">
                <LockIcon className="w-3 h-3" /> Locked
              </span>
            ) : (
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap border ${cleared ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/50' : 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800/40'}`}>
                {cleared ? '✓ Signed' : 'Pending'}
              </span>
            )}
          </div>
        </div>

        {/* Requirements list — hidden when locked to keep card clean */}
        {!locked ? (
          <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            {officeReqs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No posted requirements for this office.</p>
            ) : officeReqs.map(r => (
              <div key={r.id} className="flex items-start gap-2 text-sm min-w-0">
                <span className={`mt-0.5 shrink-0 text-xs ${r.mandatory ? 'text-rose-500' : 'text-slate-400'}`}>{r.mandatory ? '●' : '○'}</span>
                <span className="text-slate-700 dark:text-slate-300 font-medium leading-snug break-words min-w-0 overflow-hidden" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                  {r.title}{r.mandatory && <span className="ml-1 text-rose-500 font-semibold">*</span>}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <span className="text-xs font-semibold text-svci-navy dark:text-blue-400">View required offices</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* ── Clearance Ledger Summary Banner ── */}
      <Card className="!p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="font-academic text-2xl font-bold text-slate-900 dark:text-white leading-tight">
              Clearance Ledger
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Complete each office&apos;s requirements in order to receive full semester clearance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border ${allCleared
              ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-900/20 dark:border-emerald-800/60'
              : 'bg-slate-50 border-slate-200 dark:bg-slate-800/70 dark:border-slate-700'
              }`}>
              {allCleared
                ? <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                : <AlertTriangleIcon className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />}
              <div className="tabular-nums">
                <p className={`font-bold text-sm leading-tight ${allCleared ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>
                  {allCleared ? 'Fully Cleared' : `${progressPct}% Complete`}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {signedCount} of {effectiveOffices.length} offices signed
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={isDownloading}
              className="flex items-center gap-2 px-4 py-2.5 bg-svci-navy hover:bg-svci-navy-hover text-white text-sm rounded-xl font-semibold shadow-sm transition-colors cursor-pointer select-none disabled:opacity-60"
            >
              <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              {isDownloading ? 'Generating PDF…' : 'Download PDF'}
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-5">
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full origin-left transition-transform duration-300 ${allCleared ? 'bg-emerald-600' : 'bg-svci-navy dark:bg-blue-500'}`}
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
        </div>

        {/* Filter Tabs (URL-persisted) */}
        <div className="mt-5 flex flex-wrap items-center gap-2 pt-4 border-t border-slate-100 dark:border-slate-800" role="tablist" aria-label="Filter clearance offices">
          {[
            { id: 'all', label: 'All Offices', count: tabCounts.all },
            { id: 'action', label: 'Action Needed', count: tabCounts.action },
            { id: 'locked', label: 'Locked', count: tabCounts.locked },
            { id: 'signed', label: 'Signed', count: tabCounts.signed },
          ].map(tab => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 tabular-nums ${
                  isSelected
                    ? 'bg-svci-navy text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.5 rounded-md text-xs ${isSelected ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* ── Office Cards Grid ── */}
      {displayedOffices.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {displayedOffices.map(renderOfficeCard)}
        </div>
      ) : (
        <Card>
          <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-10">
            {effectiveOffices.length === 0
              ? 'No offices have been configured yet. Please contact the administrator.'
              : 'No offices match this filter.'}
          </p>
        </Card>
      )}

      {/* ── How Clearance Works ── */}
      <Card className="!p-5">
        <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <FileCheckIcon className="w-4 h-4 text-svci-navy dark:text-blue-400" />
          How the Clearance Process Works
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          {[
            { num: 1, title: 'Requirements Review', desc: "A Validator checks if you have met all posted office requirements." },
            { num: 2, title: 'Validator Approval', desc: 'Once verified by the Validator, your record is ready for office signing.' },
            { num: 3, title: 'Signatory Clearance', desc: 'The Signatory gives final approval and marks the office as Signed.' },
          ].map(s => (
            <div key={s.num} className="flex gap-3 items-start">
              <div className="shrink-0 w-6 h-6 rounded-full bg-svci-navy/10 dark:bg-blue-900/40 text-svci-navy dark:text-blue-300 border border-svci-navy/20 dark:border-blue-800 flex items-center justify-center font-bold text-xs tabular-nums">
                {s.num}
              </div>
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-200 text-sm">{s.title}</p>
                <p className="text-slate-600 dark:text-slate-400 text-xs mt-0.5 leading-relaxed">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
        ● Mandatory · ○ Optional — Asterisk (*) marks strictly required items
      </p>

      <FormModal
        isOpen={!!lockedModal}
        onClose={() => setLockedModal(null)}
        title={lockedModal?.office || 'Office Locked'}
        subtitle={lockedModal ? `${lockedModal.pendingCount} prerequisite office${lockedModal.pendingCount === 1 ? '' : 's'} remaining before this office can be cleared.` : 'This office requires prerequisites before it can be cleared.'}
        icon={LockIcon}
        size="2xl"
        footer={
          <button
            type="button"
            onClick={() => setLockedModal(null)}
            className="w-full py-2.5 text-sm text-white font-semibold rounded-xl shadow-sm transition-colors bg-svci-navy hover:bg-svci-navy-hover cursor-pointer"
          >
            Got it
          </button>
        }
      >
        <p className={modalLabelClass}>Clear these offices first</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[50vh] overflow-y-auto pr-1">
          {(lockedModal?.dependencies || []).map((dep, i) => (
            <div
              key={dep.name}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 border rounded-xl ${
                dep.cleared
                  ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50'
                  : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/50'
              }`}
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums ${
                dep.cleared
                  ? 'bg-emerald-200 dark:bg-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-200 dark:bg-amber-800 text-amber-800 dark:text-amber-300'
              }`}>
                {dep.cleared ? '✓' : (i + 1)}
              </span>
              <span className={`font-semibold text-sm leading-snug ${
                dep.cleared
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-800 dark:text-slate-200'
              }`}>{dep.name}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 text-center leading-relaxed">
          Complete all offices above so <span className="font-semibold text-slate-700 dark:text-slate-200">{lockedModal?.office}</span> can be cleared.
        </p>
      </FormModal>
    </div>
  );
};

export default StudentDashboardPage;
