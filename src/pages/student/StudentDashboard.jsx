import React, { useContext, useMemo, useState } from 'react';
import { CheckCircleIcon, AlertTriangleIcon, FileCheckIcon, BuildingIcon, UsersIcon, LockIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card, FormModal, modalLabelClass } from '../../components/Navigation';
import { getScopedOfficeName, getDepartmentForCourse } from '../../utils/helpers';
import { generateClearancePDF } from '../../utils/pdfGenerator';

const StudentDashboardPage = () => {
  const { currentUser, offices, officeCategories, requirements, students, departments, signatories, officeDependencies, isOfficeLocked, getOfficeDependencyList, showToast } = useContext(AppContext);
  const student = students.find(s => s.id === currentUser?.id) || currentUser;
  const clearances = student?.office_clearances || {};

  const checkCleared = (o) => {
    if (clearances[o] === 'Cleared') return true;
    return Object.keys(clearances).some(k => k.endsWith(` ${o}`) && clearances[k] === 'Cleared');
  };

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
      await generateClearancePDF(student, studentDeptName, studentYearLevel, clearances);
      showToast('Clearance PDF downloaded successfully!');
    } catch (err) {
      console.error(err);
      showToast('Failed to generate PDF: ' + err.message, 'error');
    } finally {
      setIsDownloading(false);
    }
  };


  // Locked office detail modal
  const [lockedModal, setLockedModal] = useState(null); // { office: string, blockedBy: string[] }

  // Determine the student's dept identifiers for matching
  const studentDeptCode = (student?.department || '').trim().toLowerCase();
  const studentDeptNameRaw = (student?.dept || '').trim().toLowerCase();

  const studentShortCode = useMemo(() => {
    const sDept = (student?.department || student?.dept || '').trim().toLowerCase();
    const found = departments.find(d =>
      (d.code || '').toLowerCase() === sDept ||
      (d.name || '').toLowerCase() === sDept
    );
    return found ? found.code : (student?.department || student?.dept);
  }, [student, departments]);

  // Helper: does a given dept_code belong to this student's department?
  const isStudentDept = (deptCode) => {
    if (!deptCode) return false;
    const code = (deptCode || '').trim().toLowerCase();
    if (studentDeptCode && studentDeptCode === code) return true;
    const deptFullName = (departments.find(d => (d.code || '').toLowerCase() === code)?.name || '').trim().toLowerCase();
    return (studentDeptNameRaw !== '' && studentDeptNameRaw === deptFullName) || (studentDeptNameRaw !== '' && studentDeptNameRaw === code);
  };

  const DEPT_SCOPED_ROLES = ['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'];

  const { deptScopedOffices, effectiveOffices, signedCount, allCleared, schoolOffices, ssgOffices } = useMemo(() => {
    const scopedOffices = [
      ...new Set(
        (signatories || [])
          .filter(s => DEPT_SCOPED_ROLES.includes(s.role) && isStudentDept(s.dept_code))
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

  // ── Difficulty tier based on number of dependencies ──
  const getDifficultyTier = (office) => {
    const count = (officeDependencies?.[office] || []).length;
    if (count >= 10) return { label: 'Critical', count, badge: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' };
    if (count >= 5) return { label: 'Hard', count, badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' };
    if (count >= 3) return { label: 'Challenging', count, badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' };
    if (count === 2) return { label: 'Medium', count, badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
    if (count === 1) return { label: 'Easy', count, badge: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300' };
    return null; // Free — no badge shown (no dependencies)
  };

  const renderOfficeCard = (office) => {
    const cleared = checkCleared(office);

    // ── Dependency lock check ──
    const locked = !cleared && isOfficeLocked(office, clearances);
    const allDependencies = locked
      ? getOfficeDependencyList(office, student?.yearLevel).map(dep => ({
          name: dep,
          cleared: checkCleared(dep)
        }))
      : [];
    const pendingCount = locked ? allDependencies.filter(d => !d.cleared).length : 0;

    const officeReqs = requirements.filter(r => {
      if (r.office !== office) return false;
      if (!r.dept_code) return true;
      const sDeptCode = (student?.department || '').trim().toLowerCase();
      const sDeptName = (student?.dept || (students.find(s => s.id === student?.id)?.dept) || '').trim().toLowerCase();
      const reqDeptCode = (r.dept_code || '').trim().toLowerCase();
      const reqDeptName = (departments.find(d => (d.code || '').toLowerCase() === reqDeptCode)?.name || '').trim().toLowerCase();
      return sDeptCode === reqDeptCode || (sDeptName !== '' && sDeptName === reqDeptName) || (sDeptName !== '' && sDeptName === reqDeptCode);
    });

    const displayOffice = getScopedOfficeName(office, studentShortCode);
    const diffTier = getDifficultyTier(office);

    // ── Card style ──
    const cardStyle = cleared
      ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-900/10 dark:border-emerald-700/60'
      : locked
        ? 'border-slate-200 bg-slate-50 dark:bg-slate-900/60 dark:border-slate-700/50 opacity-75 cursor-pointer hover:opacity-100 hover:border-slate-400 hover:shadow-md'
        : 'border-amber-200 bg-white dark:bg-slate-900 dark:border-slate-700 hover:border-amber-300 hover:shadow-lg';

    const iconStyle = cleared
      ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700'
      : locked
        ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500'
        : 'bg-amber-100 dark:bg-slate-800 text-amber-700';

    return (
      <div
        key={office}
        className={`rounded-2xl border-2 p-5 transition-all duration-300 overflow-hidden ${cardStyle}`}
        onClick={locked ? () => setLockedModal({ office: displayOffice, dependencies: allDependencies, pendingCount }) : undefined}
        title={locked ? 'Click to see why this office is locked' : undefined}
      >
        {/* Office header */}
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4 min-w-0">
          <div className="flex items-center gap-3 min-w-[140px] flex-1">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg font-black shrink-0 ${iconStyle}`}>
              {locked ? <LockIcon className="w-5 h-5" /> : displayOffice.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`font-black text-sm leading-tight break-words ${locked ? 'text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-white'}`}>
                  {displayOffice}
                </h3>
                {diffTier && (
                  <span className={`shrink-0 px-1.5 py-0.5 text-[9px] font-black rounded-full uppercase tracking-wide leading-none ${diffTier.badge}`}>
                    {diffTier.label}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                {locked ? 'Click to see why it\'s locked' : `${officeReqs.length} requirement${officeReqs.length !== 1 ? 's' : ''}`}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-1 items-end shrink-0 ml-2">
            {locked ? (
              <span className="text-xs font-black uppercase px-3 py-1.5 rounded-full whitespace-nowrap bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 flex items-center gap-1">
                <LockIcon className="w-3 h-3" /> Locked
              </span>
            ) : (
              <span className={`text-xs font-black uppercase px-3 py-1.5 rounded-full whitespace-nowrap ${cleared ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                {cleared ? '✓ Signed' : 'Not Signed'}
              </span>
            )}
          </div>
        </div>

        {/* Requirements list — hidden when locked to keep card clean */}
        {!locked && (
          <div className="space-y-2">
            {officeReqs.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic">No requirements have been posted for this office.</p>
            ) : officeReqs.map(r => (
              <div key={r.id} className="flex items-start gap-2 text-sm min-w-0">
                <span className={`mt-0.5 shrink-0 ${r.mandatory ? 'text-rose-500' : 'text-slate-400'}`}>{r.mandatory ? '●' : '○'}</span>
                <span className="text-slate-700 dark:text-slate-300 font-bold leading-snug break-words min-w-0 overflow-hidden" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                  {r.title}{r.mandatory && <span className="ml-1 text-rose-500 font-black">*</span>}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">

      {/* ── Header Row ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-black text-slate-800 dark:text-white leading-tight">My Clearance Status</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            View your clearance for each office. Complete all requirements to receive full clearance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            onClick={handleDownloadPDF}
            disabled={isDownloading}
            className="flex items-center gap-2 px-5 py-3 bg-[#092B9C] hover:bg-blue-800 text-white rounded-2xl font-bold shadow-md hover:shadow-lg transition cursor-pointer select-none disabled:opacity-60"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            {isDownloading ? 'Generating PDF...' : 'Download PDF'}
          </button>
          <div className={`flex items-center gap-3 px-5 py-3 rounded-2xl border-2 shrink-0 ${allCleared
            ? 'bg-emerald-50 border-emerald-300 dark:bg-emerald-900/20 dark:border-emerald-700'
            : 'bg-amber-50 border-amber-300 dark:bg-amber-900/10 dark:border-amber-700'
            }`}>
            {allCleared
              ? <CheckCircleIcon className="w-7 h-7 text-emerald-500 shrink-0" />
              : <AlertTriangleIcon className="w-7 h-7 text-amber-500 shrink-0" />}
            <div>
              <p className={`font-black text-base leading-tight ${allCleared ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                {allCleared ? '✅ Fully Cleared' : `${effectiveOffices.length > 0 ? Math.round((signedCount / effectiveOffices.length) * 100) : 0}% Complete`}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {allCleared ? 'All offices approved!' : `${signedCount} of ${effectiveOffices.length} offices signed`}
              </p>
            </div>
          </div>
        </div>
      </div>

        {/* ── Office Cards — all in one grid, no SSG/School labels ── */}
        {effectiveOffices.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 min-[1800px]:grid-cols-5 gap-5">
            {effectiveOffices.map(renderOfficeCard)}
          </div>
        )}

        {effectiveOffices.length === 0 && (
          <Card><p className="text-center text-slate-500 py-12 italic">No offices have been set up. Please contact the administrator.</p></Card>
        )}

        {/* ── How Clearance Works ── */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border border-blue-200 dark:border-blue-800 p-5 rounded-2xl">
          <h3 className="font-black text-blue-900 dark:text-blue-300 mb-3 flex items-center gap-2">
            <FileCheckIcon className="w-5 h-5" />
            How the Clearance Process Works
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            {[
              { num: 1, color: 'bg-blue-500', title: 'Requirements Review', desc: "A Validator checks if you've met all office requirements." },
              { num: 2, color: 'bg-cyan-500', title: 'Validator Approves', desc: 'Once approved by Validator, your record is ready for signing.' },
              { num: 3, color: 'bg-emerald-500', title: 'Signatory Signs', desc: 'A Signatory gives final approval and marks you as cleared.' },
            ].map(s => (
              <div key={s.num} className="flex gap-3">
                <div className={`flex-shrink-0 w-6 h-6 rounded-full ${s.color} text-white flex items-center justify-center font-bold text-xs`}>{s.num}</div>
                <div>
                  <p className="font-bold text-blue-900 dark:text-blue-300">{s.title}</p>
                  <p className="text-blue-800 dark:text-blue-400 text-xs">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-400 text-center mt-4">● Mandatory &nbsp;|&nbsp; ○ Optional &nbsp;— Red asterisk (*) marks strictly required items</p>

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
              className="w-full py-3 text-white font-bold rounded-2xl shadow-lg shadow-blue-900/20 transition bg-blue-600 hover:bg-blue-700"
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
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black flex-shrink-0 ${
                  dep.cleared
                    ? 'bg-emerald-200 dark:bg-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-200 dark:bg-amber-800 text-amber-700 dark:text-amber-300'
                }`}>
                  {dep.cleared ? '✓' : (i + 1)}
                </span>
                <span className={`font-bold text-sm leading-snug ${
                  dep.cleared
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-700 dark:text-slate-200'
                }`}>{dep.name}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 text-center leading-relaxed">
            Complete all offices above to unlock <span className="font-bold text-slate-600 dark:text-slate-300">{lockedModal?.office}</span>.
          </p>
        </FormModal>
    </div>
  );
};

export default StudentDashboardPage;
