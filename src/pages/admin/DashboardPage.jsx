import React, { useContext, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import * as XLSX from 'xlsx';
import {
  StudentsIcon,
  PenIcon,
  ShieldIcon,
  BookIcon,
  BuildingIcon,
  FileCheckIcon,
  FileTextIcon,
  CheckCircleIcon,
  XCircleIcon,
  AlertTriangleIcon,
  CalendarIcon,
  UsersIcon,
  ShieldCheckIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
} from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card, ModalPortal } from '../../components/Navigation';
import { getAccountStatus } from '../../utils/helpers';
import bcrypt from 'bcryptjs';

const QUICK_LINKS = [
  { path: '/students', label: 'Students', icon: StudentsIcon, iconClass: 'text-blue-500' },
  { path: '/dependencies', label: 'Dependencies', icon: LockIcon, iconClass: 'text-slate-500' },
  { path: '/departments', label: 'Departments', icon: BuildingIcon, iconClass: 'text-slate-500' },
  { path: '/eligible-students', label: 'Student Registry', icon: UsersIcon, iconClass: 'text-indigo-500' },
  { path: '/requirements', label: 'Requirements', icon: FileCheckIcon, iconClass: 'text-slate-500' },
  { path: '/year-levels', label: 'Year Levels', icon: CalendarIcon, iconClass: 'text-slate-500' },
  { path: '/signatories', label: 'Signatories', icon: PenIcon, iconClass: 'text-purple-500' },
  { path: '/admin', label: 'Admin Users', icon: ShieldIcon, iconClass: 'text-slate-500' },
  { path: '/logs', label: 'Audit Logs', icon: FileTextIcon, iconClass: 'text-slate-500' },
  { path: '/validators', label: 'Validators', icon: ShieldCheckIcon, iconClass: 'text-cyan-500' },
  { path: '/courses', label: 'Courses', icon: BookIcon, iconClass: 'text-slate-500' },
];

const DashboardPage = () => {
  const navigate = useNavigate();
  const {
    signingEnabled,
    setSigningEnabled,
    students,
    showToast,
    offices,
    signatories,
    validators,
    adminUsers,
    showConfirm,
    logAction,
    currentUser,
    isInitialized,
  } = useContext(AppContext);

  const isSuperAdmin = currentUser?.role === 'Super Admin';
  const [showWipeModal, setShowWipeModal] = useState(false);
  const [wipePassword, setWipePassword] = useState('');
  const [showWipePass, setShowWipePass] = useState(false);
  const [wiping, setWiping] = useState(false);

  const getStudentOfficeStatus = (student, office) => {
    if (!student?.office_clearances) return 'Pending';
    if (student.office_clearances[office]) return student.office_clearances[office];
    const scopedKey = Object.keys(student.office_clearances).find(k => k.endsWith(` ${office}`));
    if (scopedKey) return student.office_clearances[scopedKey];
    return 'Pending';
  };

  const stats = useMemo(() => {
    const active = students.filter(s => getAccountStatus(s) === 'Active').length;
    const inactive = students.length - active;
    const fullyCleared = students.filter(s => {
      const sCode = (s.department || '').trim().toLowerCase();
      const deptScopedForStudent = signatories
        .filter(sig =>
          ['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(sig.role) &&
          (sig.dept_code || '').trim().toLowerCase() === sCode
        )
        .map(sig => sig.office)
        .filter(Boolean);
      const allOffices = [...new Set([...offices, ...deptScopedForStudent])];
      return allOffices.length > 0 && allOffices.every(o => getStudentOfficeStatus(s, o) === 'Cleared');
    }).length;
    const clearanceRate = students.length === 0
      ? 0
      : Math.round((fullyCleared / students.length) * 100);

    return { active, inactive, fullyCleared, clearanceRate };
  }, [students, signatories, offices]);

  const recentStudents = useMemo(
    () => students.slice(0, 8),
    [students]
  );

  const exportBackupExcel = async (filePrefix = 'SVCI_Backup', extraLogEntry = null) => {
    const today = new Date().toISOString().split('T')[0];
    const formatTime = (ts) => {
      if (!ts) return '—';
      return new Date(ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
    };

    try {
      const wb1 = XLSX.utils.book_new();
      const studentHeaders = ['Student ID', 'Name', 'Course', 'Year Level', 'Email', 'Overall Status', ...offices.map(o => `[${o}]`), 'Account Expiry'];
      const studentRows = students.map(s => {
        const cleared = offices.filter(o => getStudentOfficeStatus(s, o) === 'Cleared').length;
        const total = offices.length;
        const overallStatus = total === 0 ? 'N/A' : cleared === total ? '100% Cleared' : `${Math.round((cleared / total) * 100)}% (${cleared}/${total})`;
        return [
          s.id,
          s.name || `${s.firstname || ''} ${s.lastname || ''}`.trim(),
          s.course || '—',
          s.year_level || s.yearLevel || '—',
          s.email || '—',
          overallStatus,
          ...offices.map(o => getStudentOfficeStatus(s, o)),
          s.expiry_date ? formatTime(s.expiry_date) : '—',
        ];
      });
      const ws1 = XLSX.utils.aoa_to_sheet([studentHeaders, ...studentRows]);
      ws1['!cols'] = [
        { wch: 14 }, { wch: 28 }, { wch: 22 }, { wch: 12 }, { wch: 30 }, { wch: 18 },
        ...offices.map(() => ({ wch: 14 })), { wch: 20 },
      ];
      XLSX.utils.book_append_sheet(wb1, ws1, 'Student Clearance Status');
      XLSX.writeFile(wb1, `${filePrefix}_Students_${today}.xlsx`);
    } catch (err) {
      showToast(`Student export failed: ${err.message}`, 'error');
    }

    await new Promise(r => setTimeout(r, 800));

    try {
      const { data: auditLogs, error: logsError } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false });
      if (logsError) throw new Error(logsError.message);

      const wb2 = XLSX.utils.book_new();
      const logHeaders = ['Date & Time', 'User Name', 'Role', 'Action', 'Details', 'IP Address', 'Device', 'Browser', 'OS'];
      const syntheticRow = extraLogEntry
        ? [[
            formatTime(new Date().toISOString()),
            extraLogEntry.user_name || '—',
            extraLogEntry.user_role || '—',
            extraLogEntry.action || '—',
            extraLogEntry.details || '—',
            '—', '—', '—', '—',
          ]]
        : [];
      const logRows = [
        ...syntheticRow,
        ...(auditLogs || []).map(log => [
          formatTime(log.created_at),
          log.user_name || '—',
          log.user_role || '—',
          log.action || '—',
          log.details || '—',
          log.ip_address || '—',
          log.device || '—',
          log.browser || '—',
          log.os || '—',
        ]),
      ];
      const ws2 = XLSX.utils.aoa_to_sheet([logHeaders, ...logRows]);
      ws2['!cols'] = [
        { wch: 22 }, { wch: 25 }, { wch: 20 }, { wch: 25 }, { wch: 45 },
        { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 },
      ];
      XLSX.utils.book_append_sheet(wb2, ws2, 'Audit Logs');
      XLSX.writeFile(wb2, `${filePrefix}_AuditLogs_${today}.xlsx`);
    } catch (err) {
      showToast(`Audit log export failed: ${err.message}`, 'error');
    }
  };

  const handleWipeConfirm = async () => {
    const adminRecord = adminUsers.find(
      u => (u.id === currentUser?.id || u.email === currentUser?.email) && u.role === 'Super Admin'
    );
    const expectedPassword = adminRecord?.password || currentUser?.password || '';
    if (!expectedPassword || !bcrypt.compareSync(wipePassword.trim(), expectedPassword)) {
      showToast('Incorrect password. Wipe was NOT performed.', 'error');
      return;
    }

    setWiping(true);
    await exportBackupExcel('SVCI_PreWipe_Backup');

    const allIds = students.map(s => s.id);
    for (let i = 0; i < allIds.length; i += 100) {
      await supabase.from('students').delete().in('id', allIds.slice(i, i + 100));
    }

    if (logAction) {
      logAction(currentUser, 'System Wipe', `Permanently deleted all ${allIds.length} student accounts. Pre-wipe Excel backup was auto-exported.`);
    }
    showToast('All student data wiped. Backup Excel exported successfully.', 'success');
    setWiping(false);
    setShowWipeModal(false);
    setWipePassword('');
  };

  const getClearancePercent = (student) => {
    const signedCount = offices.filter(o => getStudentOfficeStatus(student, o) === 'Cleared').length;
    const total = offices.length;
    return total === 0 ? 0 : Math.round((signedCount / total) * 100);
  };

  const metricCards = [
    { title: 'Registered Students', val: students.length, border: 'border-blue-500', text: 'text-blue-600 dark:text-blue-400' },
    { title: 'System Signatories', val: signatories.length, border: 'border-purple-500', text: 'text-purple-600 dark:text-purple-400' },
    { title: 'Validators', val: validators.length, border: 'border-cyan-500', text: 'text-cyan-600 dark:text-cyan-400' },
    { title: 'Active Accounts', val: stats.active, border: 'border-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' },
    { title: 'Deactivated / Expired', val: stats.inactive, border: 'border-rose-500', text: 'text-rose-600 dark:text-rose-400' },
    { title: '100% Cleared', val: stats.fullyCleared, border: 'border-teal-500', text: 'text-teal-600 dark:text-teal-400' },
  ];

  const maintenanceActions = [
    {
      label: 'Clear All Logs',
      onClick: async () => {
        if (!(await showConfirm('Clear ALL audit logs? This cannot be undone.', 'Clear All Logs', true))) return;
        const { data: logIds } = await supabase.from('audit_logs').select('id');
        if (!logIds?.length) return showToast('No logs to clear.', 'error');
        const ids = logIds.map(l => l.id);
        for (let i = 0; i < ids.length; i += 100) {
          await supabase.from('audit_logs').delete().in('id', ids.slice(i, i + 100));
        }
        showToast(`${ids.length} audit log(s) cleared.`);
        if (logAction) logAction(currentUser, 'Log Clearance', `Cleared all ${ids.length} audit logs.`);
      },
      variant: 'neutral',
    },
    {
      label: 'Reset Semester Clearances',
      onClick: async () => {
        if (!(await showConfirm(
          'Exports a backup, resets ALL clearances to Pending, clears validator approvals, and deletes posted requirements. Student accounts are kept. Continue?',
          'Reset Semester',
          true
        ))) return;
        showToast('Exporting backup before reset...', 'success');
        await exportBackupExcel('SVCI_PreReset_Backup', {
          user_name: currentUser?.name || currentUser?.email || 'Super Admin',
          user_role: currentUser?.role || 'Super Admin',
          action: 'System Reset',
          details: 'Initiated semester reset — clearances and requirements wiped.',
        });
        let hasStudentError = false;
        const allIds = students.map(s => s.id);
        const freshClearances = {};
        offices.forEach(o => { freshClearances[o] = 'Pending'; });
        if (allIds.length > 0) {
          for (let i = 0; i < allIds.length; i += 100) {
            const { error } = await supabase.from('students').update({
              office_clearances: freshClearances,
              requirement_approvals: {},
              status: 'PENDING',
            }).in('id', allIds.slice(i, i + 100));
            if (error) hasStudentError = true;
          }
        }
        let hasReqError = false;
        const { data: reqIds } = await supabase.from('requirements').select('id');
        if (reqIds?.length) {
          const rIds = reqIds.map(r => r.id);
          for (let i = 0; i < rIds.length; i += 100) {
            const { error } = await supabase.from('requirements').delete().in('id', rIds.slice(i, i + 100));
            if (error) hasReqError = true;
          }
        }
        if (hasStudentError || hasReqError) {
          showToast('Reset completed with some errors. Check the backup.', 'error');
        } else {
          if (logAction) {
            logAction(currentUser, 'System Reset', `Reset ${allIds.length} student clearances and deleted requirements. Backup exported.`);
          }
          showToast('Semester reset done. Backup exported.');
        }
      },
      variant: 'indigo',
    },
    {
      label: 'Purge Inactive Accounts',
      onClick: async () => {
        const idsToPurge = students
          .filter(s => {
            const acct = getAccountStatus(s);
            return acct === 'Deactivated' || acct === 'Expired';
          })
          .map(s => s.id);
        if (!idsToPurge.length) return showToast('No inactive accounts to purge.', 'error');
        if (!(await showConfirm(`Permanently delete ${idsToPurge.length} inactive account(s)?`, 'Purge Accounts', true))) return;
        let hasError = false;
        for (let i = 0; i < idsToPurge.length; i += 100) {
          const { error } = await supabase.from('students').delete().in('id', idsToPurge.slice(i, i + 100));
          if (error) hasError = true;
        }
        if (!hasError) {
          showToast(`Purged ${idsToPurge.length} inactive account(s).`);
          if (logAction) logAction(currentUser, 'Account Purge', `Deleted ${idsToPurge.length} inactive accounts.`);
        } else {
          showToast('Partial failure purging accounts.', 'error');
        }
      },
      variant: 'warning',
    },
    {
      label: 'Wipe All Student Data',
      onClick: () => {
        if (!students.length) return showToast('No students to wipe.', 'error');
        setWipePassword('');
        setShowWipePass(false);
        setShowWipeModal(true);
      },
      variant: 'danger',
    },
  ];

  const systemCtrlBtn =
    'flex-1 min-h-12 w-full py-3 flex justify-center items-center gap-2.5 rounded-xl font-bold text-[15px] leading-snug transition disabled:opacity-50 disabled:cursor-not-allowed';

  const actionBtnClass = (variant, disabled) => {
    if (disabled) {
      return 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed';
    }
    if (variant === 'danger') {
      return 'flex justify-center items-center gap-2 bg-rose-600/90 text-white hover:bg-rose-700 shadow-md';
    }
    if (variant === 'warning') {
      return 'bg-white dark:bg-slate-800 border-2 border-amber-300 dark:border-amber-900/50 text-amber-700 dark:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20';
    }
    if (variant === 'indigo') {
      return 'flex justify-center items-center gap-2 bg-white dark:bg-slate-800 border-2 border-indigo-300 dark:border-indigo-900/50 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20';
    }
    return 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 font-bold';
  };

  return (
    <div className="dashboard-fit h-full min-h-0 -m-4 md:-m-8 p-4 md:p-5 flex flex-col gap-2.5 overflow-hidden animate-fade-in">
      <div className="shrink-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 w-full">
        {metricCards.map((s, i) => (
          <Card key={i} className={`border-l-4 ${s.border} !p-4 md:!p-5 min-h-[5.5rem] flex flex-col justify-center`}>
            <p className="text-[10px] md:text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 leading-tight">
              {s.title}
            </p>
            <p className={`text-3xl md:text-[2.75rem] leading-none font-black tabular-nums mt-2 ${s.text}`}>
              {isInitialized ? s.val.toLocaleString() : '—'}
            </p>
          </Card>
        ))}
      </div>

      <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
        <div className="flex-[1.15] min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Card className="!p-4 md:!p-5 h-full min-h-0 flex flex-col overflow-hidden">
            <h3 className="font-bold text-lg text-slate-800 dark:text-white mb-3 shrink-0">Quick Navigation</h3>
            <div className="flex-1 min-h-0 grid grid-cols-2 xl:grid-cols-4 gap-3.5 content-start auto-rows-min">
              {QUICK_LINKS.map(({ path, label, icon: Icon, iconClass }) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => navigate(path)}
                  className="flex h-16 w-full items-center justify-start gap-3.5 px-5 text-left rounded-xl border border-slate-200 dark:border-slate-600/70 bg-white dark:bg-[#0f1419] font-bold text-lg text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <Icon className={`w-7 h-7 shrink-0 ${iconClass}`} />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card className="!p-5 md:!p-6 h-full min-h-0 flex flex-col overflow-hidden border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20">
            <h3 className="font-bold text-xl text-rose-700 dark:text-rose-400 mb-3 pb-3 border-b border-rose-200 dark:border-rose-900/50 shrink-0">
              System Controls
            </h3>
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              <button
                type="button"
                disabled={!isSuperAdmin}
                onClick={async () => {
                  if (await showConfirm(`Are you sure you want to ${signingEnabled ? 'DISABLE' : 'ENABLE'} system-wide manual clearance signing?`)) {
                    const newVal = !signingEnabled;
                    await supabase.from('app_settings').update({ signing_enabled: newVal }).eq('id', 1);
                    setSigningEnabled(newVal);
                    showToast(`Clearance Signing has been ${newVal ? 'ENABLED' : 'DISABLED'}.`);
                    if (logAction) {
                      logAction(
                        { name: currentUser?.name || 'Admin', roleType: 'Admin' },
                        'System Settings',
                        `Global Clearance Signing ${newVal ? 'Enabled' : 'Disabled'}`
                      );
                    }
                  }
                }}
                className={`${systemCtrlBtn} ${
                  !isSuperAdmin
                    ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800'
                    : signingEnabled
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 hover:bg-emerald-200 dark:hover:bg-emerald-900/50'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400 hover:bg-rose-200 dark:hover:bg-rose-900/50'
                }`}
                title={!isSuperAdmin ? 'Only Super Admin can change global signing settings' : undefined}
              >
                {signingEnabled ? <CheckCircleIcon className="w-5 h-5 shrink-0" /> : <XCircleIcon className="w-5 h-5 shrink-0" />}
                {signingEnabled ? 'Clearance Signing is ACTIVE' : 'Clearance Signing is DISABLED'}
              </button>

              {maintenanceActions.map(({ label, onClick, variant }) => (
                <button
                  key={label}
                  type="button"
                  disabled={!isSuperAdmin}
                  onClick={onClick}
                  className={`${systemCtrlBtn} ${actionBtnClass(variant, !isSuperAdmin)}`}
                  title={!isSuperAdmin ? 'Only Super Admin' : undefined}
                >
                  {variant === 'indigo' && <CalendarIcon className="w-5 h-5 shrink-0" />}
                  {variant === 'danger' && <AlertTriangleIcon className="w-5 h-5 shrink-0" />}
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>

        <Card className="!p-0 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex justify-between items-center px-5 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
            <h3 className="font-bold text-lg text-slate-800 dark:text-white">Registered Students</h3>
            <button
              type="button"
              onClick={() => navigate('/students')}
              className="text-sm font-bold text-[#092B9C] dark:text-blue-400 hover:underline"
            >
              View All &rarr;
            </button>
          </div>
          <div className="shrink-0 grid grid-cols-[minmax(6rem,1fr)_1.5fr_1fr_8rem] gap-2 px-5 py-3 bg-slate-100 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            <span>ID</span>
            <span>Name</span>
            <span>Course</span>
            <span>Status</span>
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            {recentStudents.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-slate-500 font-medium">
                No students registered yet.
              </div>
            ) : (
              recentStudents.map((student, idx) => {
                const pct = getClearancePercent(student);
                const colorClass =
                  pct === 100
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-400'
                    : pct >= 50
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-400'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-400';
                const barColor = pct === 100 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';
                return (
                  <button
                    key={student.id || idx}
                    type="button"
                    onClick={() => navigate('/students')}
                    className="flex-1 min-h-0 grid grid-cols-[minmax(6rem,1fr)_1.5fr_1fr_8rem] gap-2 items-center px-5 text-left border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <span className="font-mono text-sm text-slate-600 dark:text-slate-400 truncate">{student.id}</span>
                    <span className="font-bold text-slate-900 dark:text-white truncate">{student.name}</span>
                    <span className="text-slate-700 dark:text-slate-300 truncate">{student.course || '—'}</span>
                    <span className="flex items-center gap-2 justify-end">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black w-12 text-center ${colorClass}`}>
                        {pct}%
                      </span>
                      <span className="w-14 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <span className={`block h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {showWipeModal && (
        <ModalPortal>
          <div
            className="flex items-center justify-center p-6 animate-fade-in bg-black/45 dark:bg-black/60 backdrop-blur-sm"
            style={{ position: 'fixed', inset: 0 }}
            onClick={e => {
              if (e.target === e.currentTarget && !wiping) {
                setShowWipeModal(false);
                setWipePassword('');
              }
            }}
            role="presentation"
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-[2rem] shadow-[0_32px_80px_rgba(0,0,0,0.35)] overflow-hidden border border-rose-200/60 dark:border-rose-900/50"
              onClick={e => e.stopPropagation()}
              role="dialog"
            >
              <div className="px-8 pt-8 pb-6 bg-gradient-to-br from-rose-700 to-rose-500">
                <div className="flex items-center gap-4">
                  <span className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center">
                    <AlertTriangleIcon className="w-6 h-6 text-white" />
                  </span>
                  <div>
                    <h3 className="text-2xl font-black text-white">Confirm data wipe</h3>
                    <p className="text-rose-100 text-sm mt-0.5">Permanent and irreversible</p>
                  </div>
                </div>
              </div>
              <div className="px-8 py-6 space-y-5">
                <div className="rounded-2xl p-4 border border-rose-100 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/25 space-y-2.5">
                  {[
                    'Export student clearance statuses to Excel',
                    'Export audit logs to Excel',
                    'Permanently delete all student records',
                  ].map((text, i) => (
                    <p key={i} className="text-sm font-medium text-slate-700 dark:text-slate-300 flex gap-2">
                      <span className="text-rose-500 font-black">{i + 1}.</span> {text}
                    </p>
                  ))}
                </div>
                <div>
                  <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-2">
                    Super Admin password
                  </label>
                  <div className="relative">
                    <input
                      type={showWipePass ? 'text' : 'password'}
                      placeholder="Enter password to confirm…"
                      value={wipePassword}
                      onChange={e => setWipePassword(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && !wiping && wipePassword.trim() && handleWipeConfirm()}
                      className="w-full px-4 py-3.5 pr-20 border-2 border-slate-200 dark:border-slate-700 rounded-2xl bg-slate-50 dark:bg-slate-800 dark:text-white focus:outline-none focus:border-rose-400 font-mono text-sm"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowWipePass(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-rose-600 rounded-lg"
                      aria-label={showWipePass ? 'Hide password' : 'Show password'}
                    >
                      {showWipePass ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setShowWipeModal(false); setWipePassword(''); }}
                    disabled={wiping}
                    className="flex-1 py-3.5 bg-slate-100 dark:bg-slate-800 font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleWipeConfirm}
                    disabled={wiping || !wipePassword.trim()}
                    className="flex-1 py-3.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-2xl shadow-lg transition disabled:opacity-40 flex items-center justify-center gap-2 text-sm"
                  >
                    {wiping ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        Working…
                      </>
                    ) : (
                      <>
                        <AlertTriangleIcon className="w-4 h-4" />
                        Export & wipe
                      </>
                    )}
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

export default DashboardPage;
