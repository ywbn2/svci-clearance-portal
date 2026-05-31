import React, { useContext, useMemo, useState } from 'react';
import ReactDOM from 'react-dom';
import { CheckCircleIcon, AlertTriangleIcon, FileCheckIcon, BuildingIcon, UsersIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { getScopedOfficeName } from '../../utils/helpers';

// Lock icon (inline SVG — no extra import needed)
const LockIcon = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
  </svg>
);

const StudentDashboardPage = () => {
  const { currentUser, offices, officeCategories, requirements, students, departments, signatories, officeDependencies, isOfficeLocked, getOfficeDependencyList } = useContext(AppContext);
  const student = students.find(s => s.id === currentUser?.id) || currentUser;
  const clearances = student?.office_clearances || {};

  const checkCleared = (o) => {
    if (clearances[o] === 'Cleared') return true;
    return Object.keys(clearances).some(k => k.endsWith(` ${o}`) && clearances[k] === 'Cleared');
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

    const effective = [...offices, ...scopedOffices];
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
      ? getOfficeDependencyList(office).map(dep => ({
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
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3 min-w-0">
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-black text-slate-800 dark:text-white leading-tight">My Clearance Status</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            View your clearance for each office. Complete all requirements to receive full clearance.
          </p>
        </div>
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

      {/* ── Office Cards — all in one grid, no SSG/School labels ── */}
      {effectiveOffices.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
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

      {/* ── Locked Office Detail Modal (Portal — covers full screen) ── */}
      {lockedModal && ReactDOM.createPortal(
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)' }}
          className="flex items-center justify-center p-4 sm:p-6 animate-fade-in"
          onClick={() => setLockedModal(null)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-[0_32px_80px_rgba(0,0,0,0.5)] overflow-hidden border border-slate-200/60 dark:border-slate-700/60 max-h-[90vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            {/* ── Gradient Header ── */}
            <div style={{ background: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)' }} className="px-5 sm:px-8 pt-6 pb-5 flex-shrink-0">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white/10 flex items-center justify-center flex-shrink-0">
                  <LockIcon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-base sm:text-xl font-black text-white leading-tight">{lockedModal.office}</h3>
                  <p className="text-xs sm:text-sm text-slate-400 font-medium mt-0.5 hidden sm:block">This office requires prerequisites before it can be cleared</p>
                </div>
                <span className="text-xs font-bold px-2.5 sm:px-3 py-1 sm:py-1.5 bg-amber-400/20 text-amber-300 rounded-full border border-amber-400/30 flex-shrink-0 whitespace-nowrap">
                  {lockedModal.pendingCount} remaining
                </span>
              </div>
            </div>

            {/* ── Body (scrollable if many offices) ── */}
            <div className="px-5 sm:px-8 py-5 overflow-y-auto">
              <p className="text-xs font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-3">
                Clear these offices first
              </p>

              {/* Responsive grid: 1-col mobile → 2-col sm → 3-col lg */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(lockedModal.dependencies || []).map((dep, i) => (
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

              <p className="text-xs text-slate-400 dark:text-slate-500 mt-4 text-center leading-relaxed">
                Complete all offices above to unlock <span className="font-bold text-slate-600 dark:text-slate-300">{lockedModal.office}</span>.
              </p>
            </div>

            {/* ── Footer ── */}
            <div className="px-5 sm:px-8 pb-5 sm:pb-7 flex-shrink-0">
              <button
                onClick={() => setLockedModal(null)}
                className="w-full py-3 sm:py-3.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-2xl transition text-sm"
              >
                Got it
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default StudentDashboardPage;
