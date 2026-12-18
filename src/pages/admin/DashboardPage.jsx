import React, { useContext, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import * as XLSX from 'xlsx';
import { DashboardIcon, StudentsIcon, PenIcon, ShieldIcon, BookIcon, BuildingIcon, FileCheckIcon, FileTextIcon, SunIcon, MoonIcon, CheckCircleIcon, XCircleIcon, AlertTriangleIcon, CalendarIcon, UserIcon, UsersIcon, KeyIcon, LogOutIcon, EyeIcon, EyeOffIcon, PlusIcon, SaveIcon, Trash2Icon, FileSignatureIcon, UploadIcon, DownloadIcon, ChevronRightIcon, SearchIcon, MenuIcon, XIcon, SettingsIcon, ShieldCheckIcon, LockIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card, FormModal } from '../../components/Navigation';
import { getAccountStatus, resolveStudentDeptCode, getOfficeClearanceStatus, getEffectiveOfficesForStudent, isOfficeApplicableToStudent } from '../../utils/helpers';
import bcrypt from 'bcryptjs';

const DashboardPage = () => {
  const navigate = useNavigate();
  const { signingEnabled, setSigningEnabled, students, setStudents, setRequirements, departments, showToast, offices, signatories, validators, adminUsers, showConfirm, logAction, currentUser } = useContext(AppContext);
  const isSuperAdmin = currentUser?.role === 'Super Admin';

  const getStudentOfficeStatus = (student, office) => {
    if (!student || !student.office_clearances) return 'Pending';
    const deptCode = resolveStudentDeptCode(student, departments);
    return getOfficeClearanceStatus(student.office_clearances, office, deptCode);
  };



  // ── Shared helper: export TWO separate backup files ──
  // File 1: Student Clearance Statuses (.xlsx)
  // File 2: Audit Logs (.xlsx)
  // Each is independent — if one fails the other still downloads.
  const exportBackupExcel = async (filePrefix = 'SVCI_Backup', extraLogEntry = null) => {
    const today = new Date().toISOString().split('T')[0];
    const formatTime = (ts) => {
      if (!ts) return '—';
      return new Date(ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
    };

    let studentsOk = false;
    let logsOk = false;

    // ── File 1: Student Clearance Statuses ──
    try {
      const wb1 = XLSX.utils.book_new();
      const studentHeaders = ['Student ID', 'Name', 'Course', 'Year Level', 'Email', 'Overall Status', ...offices.map(o => `[${o}]`), 'Account Expiry'];
      const studentRows = students.map(s => {
        const effectiveOffices = getEffectiveOfficesForStudent(s, offices, departments, signatories);
        const cleared = effectiveOffices.filter(o => getStudentOfficeStatus(s, o) === 'Cleared').length;
        const total = effectiveOffices.length;
        const overallStatus = total === 0 ? 'N/A' : cleared === total ? '100% Cleared' : `${Math.round((cleared / total) * 100)}% (${cleared}/${total})`;
        return [
          s.id,
          s.name || `${s.firstname || ''} ${s.lastname || ''}`.trim(),
          s.course || '—',
          s.year_level || s.yearLevel || '—',
          s.email || '—',
          overallStatus,
          ...offices.map(o => (!isOfficeApplicableToStudent(o, s) ? 'N/A' : getStudentOfficeStatus(s, o))),
          s.expiration_date ? formatTime(s.expiration_date) : '—'
        ];
      });
      const ws1 = XLSX.utils.aoa_to_sheet([studentHeaders, ...studentRows]);
      ws1['!cols'] = [
        { wch: 14 }, { wch: 28 }, { wch: 22 }, { wch: 12 }, { wch: 30 }, { wch: 18 },
        ...offices.map(() => ({ wch: 14 })), { wch: 20 }
      ];
      XLSX.utils.book_append_sheet(wb1, ws1, 'Student Clearance Status');
      XLSX.writeFile(wb1, `${filePrefix}_Students_${today}.xlsx`);
      studentsOk = true;
    } catch (err) {
      showToast(`Student export failed: ${err.message}`, 'error');
    }

    // Small delay so the browser doesn't suppress the second download
    await new Promise(r => setTimeout(r, 800));

    // ── File 2: Audit Logs ──
    try {
      const { data: auditLogs, error: logsError } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false });

      if (logsError) throw new Error(logsError.message);

      const wb2 = XLSX.utils.book_new();
      const logHeaders = ['Date & Time', 'User Name', 'Role', 'Action', 'Details', 'IP Address', 'Device', 'Browser', 'OS'];

      // Prepend a synthetic row for the action being performed (not yet in DB)
      const syntheticRow = extraLogEntry ? [[
        formatTime(new Date().toISOString()),
        extraLogEntry.user_name || '—',
        extraLogEntry.user_role || '—',
        extraLogEntry.action || '—',
        extraLogEntry.details || '—',
        '—', '—', '—', '—'
      ]] : [];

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
          log.os || '—'
        ])
      ];

      const ws2 = XLSX.utils.aoa_to_sheet([logHeaders, ...logRows]);
      ws2['!cols'] = [
        { wch: 22 }, { wch: 25 }, { wch: 20 }, { wch: 25 }, { wch: 45 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }
      ];
      XLSX.utils.book_append_sheet(wb2, ws2, 'Audit Logs');
      XLSX.writeFile(wb2, `${filePrefix}_AuditLogs_${today}.xlsx`);
      logsOk = true;
    } catch (err) {
      showToast(`Audit log export failed: ${err.message}`, 'error');
    }

    return { ok: studentsOk && logsOk, studentsOk, logsOk };
  };




  const bottleneckOffices = (offices || [])
    .map(office => {
      const applicableStudents = students.filter(s => isOfficeApplicableToStudent(office, s));
      const total = applicableStudents.length;
      const cleared = applicableStudents.filter(s => getStudentOfficeStatus(s, office) === 'Cleared').length;
      const pending = Math.max(0, total - cleared);
      const pct = total === 0 ? 0 : Math.round((cleared / total) * 100);
      return { office, total, cleared, pending, pct };
    })
    .sort((a, b) => b.pending - a.pending)
    .slice(0, 6);

  return (
    <div className="animate-fade-in space-y-6">
      <div>
        <h2 className="font-academic text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">System Overview</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Real-time clearance progress and administrative controls</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          { title: "Registered Students", val: students.length, accent: "border-t-svci-navy", text: "text-svci-navy dark:text-blue-400" },
          { title: "System Signatories", val: signatories.length, accent: "border-t-indigo-600", text: "text-indigo-700 dark:text-indigo-400" },
          { title: "Validators", val: validators.length, accent: "border-t-cyan-600", text: "text-cyan-700 dark:text-cyan-400" },
          { title: "Active Accounts", val: students.filter(s => getAccountStatus(s) === 'Active').length, accent: "border-t-emerald-600", text: "text-emerald-700 dark:text-emerald-400" },
          { title: "Inactive / Expired", val: students.filter(s => getAccountStatus(s) !== 'Active').length, accent: "border-t-rose-600", text: "text-rose-700 dark:text-rose-400" },
          { title: "Fully Cleared", val: students.filter(s => {
              const allOffices = getEffectiveOfficesForStudent(s, offices, departments, signatories);
              return allOffices.length > 0 && allOffices.every(o => getStudentOfficeStatus(s, o) === 'Cleared');
            }).length, accent: "border-t-svci-gold", text: "text-emerald-700 dark:text-emerald-400" }
        ].map((s, i) => (
          <Card key={i} className={`!p-4 border-t-2 ${s.accent}`}>
            <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold leading-snug">{s.title}</p>
            <p className={`text-3xl font-bold mt-2 tabular-nums ${s.text}`}>{s.val}</p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="font-semibold text-base text-slate-900 dark:text-white">Clearance Bottlenecks</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Offices with the highest pending student queues</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/students')}
              className="text-xs font-semibold text-svci-navy dark:text-blue-400 hover:underline cursor-pointer shrink-0"
            >
              View masterlist
            </button>
          </div>

          {bottleneckOffices.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">No offices configured yet.</p>
          ) : (
            <div className="space-y-3.5">
              {bottleneckOffices.map(item => (
                <div key={item.office} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{item.office}</span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                      {item.pending} pending · {item.pct}% cleared
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full origin-left transition-transform duration-300 ${item.pct === 100 ? 'bg-emerald-600' : 'bg-svci-navy dark:bg-blue-500'}`}
                      style={{ transform: `scaleX(${item.pct / 100})` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="border-rose-200/80 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/15">
          <h3 className="font-semibold text-base text-rose-800 dark:text-rose-300 mb-4 border-b border-rose-200/80 dark:border-rose-900/50 pb-3">System Controls</h3>
          <div className="space-y-3">
            <button 
              disabled={!isSuperAdmin}
              onClick={async () => {
                if (await showConfirm(`Are you sure you want to ${signingEnabled ? 'DISABLE' : 'ENABLE'} system-wide manual clearance signing?`)) {
                  const newVal = !signingEnabled;
                  const { error } = await supabase.from('app_settings').update({ signing_enabled: newVal }).eq('id', 1);
                  if (error) return showToast(`Failed to update signing setting: ${error.message}`, 'error');
                  setSigningEnabled(newVal);
                  showToast(`Clearance Signing has been ${newVal ? 'ENABLED' : 'DISABLED'}.`);
                  if (logAction) logAction({ name: currentUser?.name || 'Admin', roleType: 'Admin' }, `System Settings`, `Global Clearance Signing ${newVal ? 'Enabled' : 'Disabled'}`);
                }
              }} 
              className={`flex justify-center items-center gap-2 w-full py-2.5 text-sm rounded-xl font-semibold shadow-sm transition-colors cursor-pointer ${!isSuperAdmin ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500' : (signingEnabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 hover:bg-emerald-200' : 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300 hover:bg-rose-200')}`}
              title={!isSuperAdmin ? "Only Super Admin can change global signing settings" : ""}
            >
              {signingEnabled ? <><CheckCircleIcon className="w-4 h-4" /> Clearance Signing is Active</> : <><XCircleIcon className="w-4 h-4" /> Clearance Signing is Disabled</>}
            </button>
            <button 
              disabled={!isSuperAdmin}
              onClick={async () => {
                if (await showConfirm("Are you sure you want to clear ALL audit logs? This cannot be undone.", "Clear All Logs", true)) {
                  let totalDeleted = 0;
                  let hasError = false;
                  while (true) {
                    const { data: logIds, error: fetchErr } = await supabase.from('audit_logs').select('id').limit(500);
                    if (fetchErr) { hasError = true; break; }
                    if (!logIds || logIds.length === 0) break;
                    const ids = logIds.map(l => l.id);
                    for (let i = 0; i < ids.length; i += 100) {
                      const chunk = ids.slice(i, i + 100);
                      const { error: delErr } = await supabase.from('audit_logs').delete().in('id', chunk);
                      if (delErr) { hasError = true; break; }
                      totalDeleted += chunk.length;
                    }
                    if (hasError || logIds.length < 500) break;
                  }
                  if (hasError) return showToast(`Audit log clearance encountered errors (${totalDeleted} removed).`, 'error');
                  if (totalDeleted === 0) return showToast("No logs to clear.", "error");
                  showToast(`${totalDeleted} audit log(s) cleared successfully.`);
                  if (logAction) logAction(currentUser, `Log Clearance`, `Cleared all ${totalDeleted} audit logs.`);
                }
              }} 
              className={`w-full py-2 font-bold rounded-xl transition ${!isSuperAdmin ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700' : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 font-bold rounded-xl hover:bg-slate-100'}`}
              title={!isSuperAdmin ? "Only Super Admin can clear audit logs" : ""}
            >Clear All Logs</button>
            <button 
              disabled={!isSuperAdmin}
              onClick={async () => {
                if (await showConfirm("WARNING: This will export a backup of all clearance statuses and audit logs, reset ALL students' clearances to PENDING, and permanently delete ALL posted requirements for a new semester. Student accounts will NOT be deleted. Continue?", "Reset Semester", true)) {
                  // 1. Export backup Excel BEFORE resetting — pass the reset action as a synthetic log entry
                  // so it appears in the exported log even though it's written to DB after the export
                  showToast('Exporting backup before reset...', 'success');
                  const backup = await exportBackupExcel('SVCI_PreReset_Backup', {
                    user_name: currentUser?.name || currentUser?.email || 'Super Admin',
                    user_role: currentUser?.role || 'Super Admin',
                    action: 'System Reset',
                    details: `Initiated semester reset — all clearances and validator approvals will be wiped, all requirements deleted.`
                  });
                  if (!backup.ok) {
                    return showToast('Backup export failed. Semester reset was aborted to prevent data loss.', 'error');
                  }

                  // 2. Reset all clearances AND validator approvals to Pending/empty
                  let hasStudentError = false;
                  const allIds = students.map(s => s.id);
                  const freshClearances = {};
                  offices.forEach(o => { freshClearances[o] = 'Pending'; });
                  if (allIds.length > 0) {
                    for (let i = 0; i < allIds.length; i += 100) {
                      const { error } = await supabase.from('students')
                        .update({
                          office_clearances: freshClearances,
                          requirement_approvals: {},   // clears all validator approvals
                          status: 'PENDING'
                        })
                        .in('id', allIds.slice(i, i + 100));
                      if (error) hasStudentError = true;
                    }
                  }

                  // 3. Delete all posted requirements
                  let hasReqError = false;
                  const { data: reqIds } = await supabase.from('requirements').select('id');
                  if (reqIds && reqIds.length > 0) {
                    const rIds = reqIds.map(r => r.id);
                    for (let i = 0; i < rIds.length; i += 100) {
                      const { error } = await supabase.from('requirements').delete().in('id', rIds.slice(i, i + 100));
                      if (error) hasReqError = true;
                    }
                  }

                  if (hasStudentError || hasReqError) {
                    showToast('Semester reset completed with some errors. Check the exported backup.', 'error');
                  } else {
                    setStudents(prev => prev.map(s => ({
                      ...s,
                      office_clearances: { ...freshClearances },
                      requirement_approvals: {},
                      status: 'PENDING'
                    })));
                    if (typeof setRequirements === 'function') setRequirements([]);
                    if (logAction) logAction(currentUser, 'System Reset', `Reset all ${allIds.length} student clearances and deleted all requirements for a new semester. Pre-reset Excel backup was auto-exported.`);
                    showToast('Semester reset done. Backup Excel exported successfully.');
                  }
                }
              }} 
              className={`w-full py-2 font-bold rounded-xl transition flex items-center justify-center gap-2 ${!isSuperAdmin ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 border-2 border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700' : 'bg-white dark:bg-slate-800 border-2 border-indigo-300 dark:border-indigo-900/50 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20'}`}
              title={!isSuperAdmin ? "Only Super Admin can reset the semester" : ""}
            ><CalendarIcon className="w-4 h-4" /> Reset Semester Clearances</button>
            
            <button 
              disabled={!isSuperAdmin}
              onClick={async () => {
                const idsToPurge = students.filter(s => {
                  const acct = getAccountStatus(s);
                  return acct === 'Deactivated' || acct === 'Expired';
                }).map(s => s.id);
                if (idsToPurge.length === 0) return showToast("No deactivated or expired accounts found to purge.", "error");
                if (await showConfirm(`Are you sure you want to permanently DELETE ${idsToPurge.length} inactive account(s)? This cannot be undone.`)) {
                  let hasError = false;
                  for (let i = 0; i < idsToPurge.length; i += 100) {
                    const { error } = await supabase.from('students').delete().in('id', idsToPurge.slice(i, i + 100));
                    if (error) hasError = true;
                  }
                  if (!hasError) {
                    showToast(`Successfully purged ${idsToPurge.length} inactive student accounts.`);
                    if (logAction) logAction(currentUser, `Account Purge`, `Deleted ${idsToPurge.length} inactive student accounts.`);
                  } else {
                    showToast("Partial failure purging accounts.", "error");
                  }
                }
              }} 
              className={`w-full py-2 font-bold rounded-xl transition ${!isSuperAdmin ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 border-2 border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700' : 'bg-white dark:bg-slate-800 border-2 border-amber-300 dark:border-amber-900/50 text-amber-700 dark:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20'}`}
              title={!isSuperAdmin ? "Only Super Admin can purge inactive accounts" : ""}
            >Purge Inactive Accounts</button>


          </div>
        </Card>
      </div>

      <Card>
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-semibold text-base text-slate-900 dark:text-white">Registered Students</h3>
          <button onClick={() => navigate('/students')} className="text-sm font-semibold text-svci-navy dark:text-blue-400 hover:underline">View all students</button>
        </div>
        <div className="overflow-x-auto border dark:border-slate-700 rounded-lg">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-100 dark:bg-slate-900/80 border-b dark:border-slate-700 text-slate-800 dark:text-slate-200">
              <tr>
                <th className="p-4">ID</th>
                <th className="p-4">Name</th>
                <th className="p-4">Course</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="text-slate-700 dark:text-slate-300">
              {students.slice(0, 5).map((student, idx) => (
                <tr key={idx} className="border-b last:border-0 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                  <td className="p-4">{student.id}</td>
                  <td className="p-4 font-bold text-slate-900 dark:text-white">{student.name}</td>
                  <td className="p-4">{student.course}</td>
                  <td className="p-4">
                   {(() => {
                     const effectiveOffices = getEffectiveOfficesForStudent(student, offices, departments, signatories);
                     const signedCount = effectiveOffices.filter(o => getStudentOfficeStatus(student, o) === 'Cleared').length;
                     const total = effectiveOffices.length;
                     const percentage = total === 0 ? 0 : Math.round((signedCount / total) * 100);
                     const colorClass = percentage === 100 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-400' : percentage >= 50 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-400' : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-400';
                     const barColor = percentage === 100 ? 'bg-emerald-500' : percentage >= 50 ? 'bg-amber-500' : 'bg-rose-500';
                     return (
                       <div className="flex items-center gap-3 w-32">
                         <span className={`px-2 py-1 rounded-md text-[10px] font-black w-14 text-center shrink-0 ${colorClass}`}>
                           {percentage}%
                         </span>
                         <div className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                           <div className={`h-full rounded-full transition-colors duration-500 ${barColor}`} style={{ width: `${percentage}%` }}></div>
                         </div>
                       </div>
                     );
                   })()}
                  </td>
                </tr>
              ))}
              {students.length === 0 && (
                <tr>
                  <td colSpan="4" className="p-4 text-center text-slate-500">No students registered yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>


    </div>
  );
};

export default DashboardPage;
