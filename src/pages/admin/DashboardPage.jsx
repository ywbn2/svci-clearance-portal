import React, { useContext, useState } from 'react';
import ReactDOM from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import * as XLSX from 'xlsx';
import { DashboardIcon, StudentsIcon, PenIcon, ShieldIcon, BookIcon, BuildingIcon, FileCheckIcon, FileTextIcon, SunIcon, MoonIcon, CheckCircleIcon, XCircleIcon, AlertTriangleIcon, CalendarIcon, UserIcon, UsersIcon, KeyIcon, LogOutIcon, EyeIcon, EyeOffIcon, PlusIcon, SaveIcon, Trash2Icon, FileSignatureIcon, UploadIcon, DownloadIcon, ChevronRightIcon, SearchIcon, MenuIcon, XIcon, SettingsIcon, ShieldCheckIcon, LockIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { getAccountStatus, resolveStudentDeptCode, getOfficeClearanceStatus } from '../../utils/helpers';
import bcrypt from 'bcryptjs';

const DashboardPage = () => {
  const navigate = useNavigate();
  const { signingEnabled, setSigningEnabled, students, setStudents, departments, showToast, offices, signatories, validators, adminUsers, showConfirm, logAction, currentUser } = useContext(AppContext);
  const isSuperAdmin = currentUser?.role === 'Super Admin';

  const getStudentOfficeStatus = (student, office) => {
    if (!student || !student.office_clearances) return 'Pending';
    const deptCode = resolveStudentDeptCode(student, departments);
    return getOfficeClearanceStatus(student.office_clearances, office, deptCode);
  };

  // --- Wipe All Data: Password Modal State ---
  const [showWipeModal, setShowWipeModal] = useState(false);
  const [wipePassword, setWipePassword] = useState('');
  const [showWipePass, setShowWipePass] = useState(false);
  const [wiping, setWiping] = useState(false);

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

  const handleWipeConfirm = async () => {
    // 1. Verify superadmin password against admin_users table (bcrypt-aware)
    const adminRecord = adminUsers.find(
      u => (u.id === currentUser?.id || u.email === currentUser?.email) && u.role === 'Super Admin'
    );
    const expectedPassword = adminRecord?.password || currentUser?.password || '';
    if (!expectedPassword || !bcrypt.compareSync(wipePassword.trim(), expectedPassword)) {
      showToast('Incorrect password. Wipe was NOT performed.', 'error');
      return;
    }

    setWiping(true);

    // 2. Export backup Excel BEFORE wiping — abort if backup fails
    const backup = await exportBackupExcel('SVCI_PreWipe_Backup');
    if (!backup.ok) {
      setWiping(false);
      showToast('Backup export failed. Wipe was aborted to prevent data loss.', 'error');
      return;
    }

    // 3. Perform the actual wipe and track errors
    const allIds = students.map(s => s.id);
    const deletedIds = new Set();
    let hasDeleteError = false;
    for (let i = 0; i < allIds.length; i += 100) {
      const chunk = allIds.slice(i, i + 100);
      const { error } = await supabase.from('students').delete().in('id', chunk);
      if (error) hasDeleteError = true;
      else chunk.forEach(id => deletedIds.add(id));
    }

    if (deletedIds.size > 0 && setStudents) {
      setStudents(prev => prev.filter(s => !deletedIds.has(s.id)));
    }

    if (hasDeleteError) {
      showToast(`Wipe completed with errors (${deletedIds.size}/${allIds.length} deleted).`, 'error');
    } else {
      if (logAction) logAction(currentUser, 'System Wipe', `Permanently deleted all ${allIds.length} student accounts. Pre-wipe Excel backup was auto-exported.`);
      showToast('All student data wiped. Backup Excel exported successfully.', 'success');
    }

    setWiping(false);
    setShowWipeModal(false);
    setWipePassword('');
  };

  return (
    <div className="animate-fade-in space-y-8">
      <div>
        <h2 className="text-3xl font-black text-slate-800 dark:text-white">System Overview</h2>
        <p className="text-slate-500 dark:text-slate-400">Clearance Management Analytics</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-6">
        {[
          { title: "Registered Students", val: students.length, color: "border-blue-500 text-blue-600 dark:text-blue-400" },
          { title: "System Signatories", val: signatories.length, color: "border-purple-500 text-purple-600 dark:text-purple-400" },
          { title: "Validators", val: validators.length, color: "border-cyan-500 text-cyan-600 dark:text-cyan-400" },
          { title: "Active Accounts", val: students.filter(s => getAccountStatus(s) === 'Active').length, color: "border-emerald-500 text-emerald-600 dark:text-emerald-400" },
          { title: "Deactivated / Expired", val: students.filter(s => getAccountStatus(s) !== 'Active').length, color: "border-rose-500 text-rose-600 dark:text-rose-400" },
          { title: "100% Cleared", val: students.filter(s => {
              // Build the effective office list for this student (global + dept-scoped)
              const sCode = resolveStudentDeptCode(s, departments).toLowerCase();
              const deptScopedForStudent = signatories
                .filter(sig => ['Dept. Dean','Dept. Treasurer','Dept. Governor','Dept. Adviser'].includes(sig.role) && (sig.dept_code||'').trim().toLowerCase() === sCode)
                .map(sig => sig.office).filter(Boolean);
              const allOffices = [...new Set([...offices, ...deptScopedForStudent])];
              return allOffices.length > 0 && allOffices.every(o => getStudentOfficeStatus(s, o) === 'Cleared');
            }).length, color: "border-teal-500 text-teal-600 dark:text-teal-400" }
        ].map((s, i) => (
          <Card key={i} className={`border-l-4 ${s.color.split(' ')[0]}`}>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-black uppercase tracking-widest leading-tight">{s.title}</p>
            <h2 className={`text-4xl font-black mt-2 ${s.color.split(' ').slice(1).join(' ')}`}>{s.val}</h2>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <h3 className="font-bold text-lg mb-4 text-slate-800 dark:text-white">Quick Navigation</h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button onClick={() => navigate('/students')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><StudentsIcon className="w-5 h-5 text-slate-500" /> Students</button>
            <button onClick={() => navigate('/eligible-students')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><UsersIcon className="w-5 h-5 text-indigo-500" /> Student Registry</button>
            <button onClick={() => navigate('/signatories')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><PenIcon className="w-5 h-5 text-slate-500" /> Signatories</button>
            <button onClick={() => navigate('/validators')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><ShieldCheckIcon className="w-5 h-5 text-slate-500" /> Validators</button>
            <button onClick={() => navigate('/dependencies')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><LockIcon className="w-5 h-5 text-slate-500" /> Dependencies</button>
            <button onClick={() => navigate('/requirements')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><FileCheckIcon className="w-5 h-5 text-slate-500" /> Requirements</button>
            <button onClick={() => navigate('/admin')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><ShieldIcon className="w-5 h-5 text-slate-500" /> Admin Users</button>
            <button onClick={() => navigate('/courses')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><BookIcon className="w-5 h-5 text-slate-500" /> Courses</button>
            <button onClick={() => navigate('/departments')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><BuildingIcon className="w-5 h-5 text-slate-500" /> Departments</button>
            <button onClick={() => navigate('/year-levels')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><CalendarIcon className="w-5 h-5 text-slate-500" /> Year Levels</button>
            <button onClick={() => navigate('/logs')} className="flex items-center gap-2 p-3 text-left border dark:border-slate-600 rounded-lg font-bold hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white transition text-xs"><FileTextIcon className="w-5 h-5 text-slate-500" /> Audit Logs</button>
          </div>
        </Card>

        <Card className="border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20">
          <h3 className="font-bold text-lg text-rose-700 dark:text-rose-400 mb-4 border-b border-rose-200 dark:border-rose-900/50 pb-2">System Controls</h3>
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
              className={`flex justify-center items-center gap-2 w-full py-3 rounded-xl font-bold shadow-sm transition-all ${!isSuperAdmin ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500' : (signingEnabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 hover:bg-emerald-200' : 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400 hover:bg-rose-200')}`}
              title={!isSuperAdmin ? "Only Super Admin can change global signing settings" : ""}
            >
              {signingEnabled ? <><CheckCircleIcon className="w-5 h-5" /> Clearance Signing is ACTIVE</> : <><XCircleIcon className="w-5 h-5" /> Clearance Signing is DISABLED</>}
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

            <button 
              disabled={!isSuperAdmin}
              onClick={() => {
                if (students.length === 0) return showToast("No students to wipe.", "error");
                setWipePassword('');
                setShowWipePass(false);
                setShowWipeModal(true);
              }} 
              className={`flex justify-center items-center gap-2 w-full py-2 font-bold rounded-xl shadow-md transition ${!isSuperAdmin ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500' : 'bg-rose-600/90 text-white hover:bg-rose-700'}`}
              title={!isSuperAdmin ? "Only Super Admin can wipe student data" : ""}
            ><AlertTriangleIcon className="w-4 h-4" /> Wipe All Student Data</button>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-bold text-lg text-slate-800 dark:text-white">Registered Students</h3>
          <button onClick={() => navigate('/students')} className="text-sm font-bold text-[#092B9C] dark:text-blue-400 hover:underline">View All &rarr;</button>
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
                     const signedCount = offices.filter(o => getStudentOfficeStatus(student, o) === 'Cleared').length;
                     const total = offices.length;
                     const percentage = total === 0 ? 0 : Math.round((signedCount / total) * 100);
                     const colorClass = percentage === 100 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-400' : percentage >= 50 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-400' : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-400';
                     const barColor = percentage === 100 ? 'bg-emerald-500' : percentage >= 50 ? 'bg-amber-500' : 'bg-rose-500';
                     return (
                       <div className="flex items-center gap-3 w-32">
                         <span className={`px-2 py-1 rounded-md text-[10px] font-black w-14 text-center shrink-0 ${colorClass}`}>
                           {percentage}%
                         </span>
                         <div className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                           <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${percentage}%` }}></div>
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

      {/* ── Wipe All Data: Password Confirmation Modal (Portal) ── */}
      {showWipeModal && ReactDOM.createPortal(
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(2px)' }}
          className="flex items-center justify-center p-6 animate-fade-in"
          onClick={(e) => { if (e.target === e.currentTarget && !wiping) { setShowWipeModal(false); setWipePassword(''); } }}
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-[0_32px_80px_rgba(0,0,0,0.5)] overflow-hidden border border-rose-200/50 dark:border-rose-900/60">

            {/* ── Gradient Header Banner ── */}
            <div style={{ background: 'linear-gradient(135deg, #be123c 0%, #e11d48 60%, #f43f5e 100%)' }} className="px-8 pt-8 pb-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center flex-shrink-0">
                  <AlertTriangleIcon className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-white tracking-tight">Confirm Data Wipe</h3>
                  <p className="text-rose-200 text-sm font-medium mt-0.5">This action is permanent and irreversible</p>
                </div>
              </div>
            </div>

            {/* ── Body ── */}
            <div className="px-8 py-6 space-y-5">

              {/* Steps */}
              <div className="bg-rose-50 dark:bg-rose-950/25 rounded-2xl p-4 border border-rose-100 dark:border-rose-900/40">
                <p className="text-xs font-black uppercase tracking-widest text-rose-600 dark:text-rose-400 mb-3">What will happen</p>
                <div className="space-y-2.5">
                  {[
                    { icon: '📊', text: 'Export all student clearance statuses to Excel' },
                    { icon: '📋', text: 'Export all system audit logs to Excel' },
                    { icon: '🗑️', text: 'Permanently delete all student records' },
                  ].map((step, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <span className="text-base leading-none mt-0.5">{step.icon}</span>
                      <p className="text-sm text-slate-700 dark:text-slate-300 font-medium leading-snug">{step.text}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Password field */}
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-2">
                  Super Admin Password
                </label>
                <div className="relative">
                  <input
                    type={showWipePass ? 'text' : 'password'}
                    placeholder="Enter your password to confirm..."
                    value={wipePassword}
                    onChange={e => setWipePassword(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !wiping && wipePassword.trim() && handleWipeConfirm()}
                    className="w-full px-4 py-3.5 pr-20 border-2 border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 dark:text-white focus:outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20 font-mono text-sm transition-all"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowWipePass(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1 text-xs font-bold text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 uppercase tracking-wider transition-colors rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20"
                  >
                    {showWipePass ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => { setShowWipeModal(false); setWipePassword(''); }}
                  disabled={wiping}
                  className="flex-1 py-3.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  onClick={handleWipeConfirm}
                  disabled={wiping || !wipePassword.trim()}
                  style={!wiping && wipePassword.trim() ? { background: 'linear-gradient(135deg, #be123c, #e11d48)' } : {}}
                  className="flex-1 py-3.5 text-white font-bold rounded-xl shadow-lg shadow-rose-500/30 transition-all disabled:opacity-40 disabled:bg-slate-400 disabled:shadow-none flex items-center justify-center gap-2 text-sm"
                >
                  {wiping ? (
                    <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin flex-shrink-0" /><span>Exporting &amp; Wiping...</span></>
                  ) : (
                    <><AlertTriangleIcon className="w-4 h-4 flex-shrink-0" /><span>Export &amp; Wipe Data</span></>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default DashboardPage;
