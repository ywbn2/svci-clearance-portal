import React, { useState, useContext, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import { BookIcon, KeyIcon, ShieldIcon, UserIcon, AlertTriangleIcon, FileTextIcon, Trash2Icon } from '../../icons';
import * as XLSX from 'xlsx';
import { AppContext } from '../../context/AppContext';
import { Card, FormModal, modalLabelClass } from '../../components/Navigation';
import { computeExpirationDate, getAccountStatus, getDepartmentForCourse, getRemainingDays, resolveStudentDeptCode } from '../../utils/helpers';
import emailjs from '@emailjs/browser';

const roleBadge = {
  Student: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  Signatory: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  Validator: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  Admin: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
};

const statusClass = (value) => {
  if (value === 'Active') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400';
  if (value === 'Expired') return 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400';
  return 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400';
};

const inputClass =
  'w-full px-3 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-svci-navy/20 focus:border-svci-navy dark:focus:border-blue-500';

const selectClass =
  'w-full px-3 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-svci-navy/20 focus:border-svci-navy dark:focus:border-blue-500';

const StudentProfilePage = () => {
  const { currentUser, setCurrentUser, students, setStudents, setSignatories, setValidators, courses, departments, yearLevels, showToast, offices, adminUsers, logAction } = useContext(AppContext);
  const isStudent = currentUser?.roleType === 'Student';
  const student = isStudent ? (students.find(s => s.id === currentUser?.id) || currentUser) : currentUser;

  const [pwForm, setPwForm] = useState({ current: '', newPw: '', confirm: '' });
  const [showPwModal, setShowPwModal] = useState(false);
  const [showNewPwModal, setShowNewPwModal] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

  // Email Verification States
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [generatedCode, setGeneratedCode] = useState('');
  const [userCode, setUserCode] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);

  // Password Verification States
  const [showPwVerifyModal, setShowPwVerifyModal] = useState(false);
  const [pwGeneratedCode, setPwGeneratedCode] = useState('');
  const [pwUserCode, setPwUserCode] = useState('');
  const [verifyingPwChange, setVerifyingPwChange] = useState(false);
  const [sendingPwCode, setSendingPwCode] = useState(false);

  // Email Change States
  const [showEditEmailModal, setShowEditEmailModal] = useState(false);
  const [showEmailChangeVerifyModal, setShowEmailChangeVerifyModal] = useState(false);
  const [emailChangeForm, setEmailChangeForm] = useState({ newEmail: '' });
  const [emailChangeGeneratedCode, setEmailChangeGeneratedCode] = useState('');
  const [emailChangeUserCode, setEmailChangeUserCode] = useState('');
  const [sendingEmailChangeCode, setSendingEmailChangeCode] = useState(false);
  const [updatingEmail, setUpdatingEmail] = useState(false);

  const handleSendVerificationCode = async () => {
    if (!student?.email) return showToast('No email address available.', 'error');
    setSendingCode(true);
    setUserCode('');

    try {
      const { data: otpRes, error: otpErr } = await supabase.rpc('create_verification_otp', {
        p_email: student.email,
        p_purpose: 'verify_email',
      });
      if (otpErr || !otpRes?.success) {
        throw new Error(otpErr?.message || otpRes?.message || 'Failed to generate verification code.');
      }
      const code = otpRes.code;
      const templateParams = {
        to_email: student.email,
        to_name: student.firstname || student.name || 'Student',
        message: `Your account verification code is: ${code} (expires in 10 minutes)`
      };
      await emailjs.send(
        import.meta.env.VITE_EMAILJS_SERVICE_ID || 'service_0r4tx49',
        import.meta.env.VITE_EMAILJS_TEMPLATE_ID || 'template_gk42m8r',
        templateParams,
        import.meta.env.VITE_EMAILJS_PUBLIC_KEY || 'hZ46URb2jaXrMXLME'
      );
      showToast(`Verification code sent to ${student.email}`);
      setShowVerifyModal(true);
    } catch (err) {
      showToast("Failed to send code: " + (err.text || err.message || JSON.stringify(err)), 'error');
      console.error(err);
    } finally {
      setSendingCode(false);
    }
  };

  const handleVerifyEmail = async () => {
    if (!userCode.trim()) return showToast('Please enter the verification code.', 'error');
    setVerifyingEmail(true);

    const { data, error } = await supabase.rpc('verify_and_consume_otp', {
      p_email: student.email,
      p_purpose: 'verify_email',
      p_code: userCode.trim(),
      p_student_id: String(student.id),
      p_new_password: null,
    });
    setVerifyingEmail(false);

    if (error) return showToast('Verification failed: ' + error.message, 'error');
    if (!data?.success) return showToast(data?.message || 'Invalid verification code.', 'error');

    const updatedStudent = { ...student, email_verified: true };
    setStudents(students.map(s => s.id === student.id ? updatedStudent : s));
    setCurrentUser({ ...currentUser, email_verified: true });

    showToast('Email verified successfully!', 'success');
    setShowVerifyModal(false);
    setGeneratedCode('');
    setUserCode('');
  };

  const handleOpenEditEmail = () => {
    setEmailChangeForm({ newEmail: '' });
    if (student?.email_verified) {
      handleSendEmailChangeCode();
    } else {
      setShowEditEmailModal(true);
    }
  };

  const handleSendEmailChangeCode = async () => {
    if (!student?.email) return showToast('No email address available.', 'error');
    setSendingEmailChangeCode(true);
    setEmailChangeUserCode('');

    try {
      const { data: otpRes, error: otpErr } = await supabase.rpc('create_verification_otp', {
        p_email: student.email,
        p_purpose: 'change_email',
      });
      if (otpErr || !otpRes?.success) {
        throw new Error(otpErr?.message || otpRes?.message || 'Failed to generate authorization code.');
      }
      const code = otpRes.code;
      const templateParams = {
        to_email: student.email,
        to_name: student.firstname || student.name || 'Student',
        message: `Your authorization code to change your email address is: ${code} (expires in 10 minutes)`
      };
      await emailjs.send(
        import.meta.env.VITE_EMAILJS_SERVICE_ID || 'service_0r4tx49',
        import.meta.env.VITE_EMAILJS_TEMPLATE_ID || 'template_gk42m8r',
        templateParams,
        import.meta.env.VITE_EMAILJS_PUBLIC_KEY || 'hZ46URb2jaXrMXLME'
      );
      showToast(`Authorization code sent to ${student.email}`);
      setShowEmailChangeVerifyModal(true);
    } catch (err) {
      showToast("Failed to send code: " + (err.text || err.message || JSON.stringify(err)), 'error');
      console.error(err);
    } finally {
      setSendingEmailChangeCode(false);
    }
  };

  const handleVerifyEmailChangeCode = async () => {
    if (!emailChangeUserCode.trim()) {
      return showToast('Please enter the authorization code.', 'error');
    }
    const { data, error } = await supabase.rpc('verify_and_consume_otp', {
      p_email: student.email,
      p_purpose: 'change_email',
      p_code: emailChangeUserCode.trim(),
      p_student_id: null,
      p_new_password: null,
    });
    if (error || !data?.success) {
      return showToast(error?.message || data?.message || 'Invalid authorization code.', 'error');
    }
    setShowEmailChangeVerifyModal(false);
    setShowEditEmailModal(true);
  };

  const handleSaveNewEmail = async () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailChangeForm.newEmail) return showToast('Please enter a new email address.', 'error');
    if (!emailRegex.test(emailChangeForm.newEmail)) return showToast('Please enter a valid email address.', 'error');
    if (emailChangeForm.newEmail.toLowerCase() === (student?.email || '').toLowerCase()) {
      return showToast('New email must be different from current email.', 'error');
    }

    setUpdatingEmail(true);
    const { error } = await supabase
      .from('students')
      .update({ 
        email: emailChangeForm.newEmail.toLowerCase(),
        email_verified: false
      })
      .eq('id', student.id);
    setUpdatingEmail(false);

    if (error) return showToast('Failed to update email: ' + error.message, 'error');

    const updatedStudent = { 
      ...student, 
      email: emailChangeForm.newEmail.toLowerCase(), 
      email_verified: false 
    };
    setStudents(students.map(s => s.id === student.id ? updatedStudent : s));
    setCurrentUser({ 
      ...currentUser, 
      email: emailChangeForm.newEmail.toLowerCase(), 
      email_verified: false 
    });

    showToast('Email address updated successfully! Please verify your new email.');
    setShowEditEmailModal(false);
    setEmailChangeGeneratedCode('');
    setEmailChangeUserCode('');
    setEmailChangeForm({ newEmail: '' });
  };

  const [keyForm, setKeyForm] = useState({ currentPassword: '', newKey: '' });
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [changingKey, setChangingKey] = useState(false);

  const [showAcademicModal, setShowAcademicModal] = useState(false);
  const [savingAcademic, setSavingAcademic] = useState(false);
  const [academicForm, setAcademicForm] = useState({ course: '', yearLevel: '' });

  const previewDept = useMemo(
    () => getDepartmentForCourse(academicForm.course, departments),
    [academicForm.course, departments]
  );

  const isSignatory = currentUser?.roleType === 'Signatory';
  const isValidator = currentUser?.roleType === 'Validator';
  const hasSecretKey = isSignatory || isValidator;
  const roleType = currentUser?.roleType || 'Student';

  const closePwModal = () => {
    setShowPwModal(false);
    setPwForm({ current: '', newPw: '', confirm: '' });
  };

  const closeKeyModal = () => {
    setShowKeyModal(false);
    setKeyForm({ currentPassword: '', newKey: '' });
  };

  const openAcademicModal = () => {
    setAcademicForm({
      course: student?.course || '',
      yearLevel: student?.yearLevel || '',
    });
    setShowAcademicModal(true);
  };

  const closeAcademicModal = () => {
    setShowAcademicModal(false);
    setAcademicForm({ course: '', yearLevel: '' });
  };

  const handleSaveAcademic = async () => {
    if (!academicForm.course) return showToast('Please select a course.', 'error');
    if (!academicForm.yearLevel) return showToast('Please select a year level.', 'error');

    const assignedDept = previewDept?.code || 'Unassigned';
    const courseChanged = academicForm.course !== student?.course;
    const yearChanged = academicForm.yearLevel !== student?.yearLevel;

    if (!courseChanged && !yearChanged) {
      closeAcademicModal();
      return showToast('No changes to save.');
    }

    const updatePayload = {
      course: academicForm.course,
      yearLevel: academicForm.yearLevel,
      dept: assignedDept,
    };

    if (yearChanged) {
      const todayStr = new Date().toISOString().split('T')[0];
      const baseDate = student?.signup_date || todayStr;
      const computedExp = computeExpirationDate(baseDate, academicForm.yearLevel);
      // Never shorten an active student's expiration date into the past (prevents accidental self-lockout)
      const currentExp = student?.expiration_date || todayStr;
      updatePayload.expiration_date = computedExp > currentExp ? computedExp : (currentExp > todayStr ? currentExp : computeExpirationDate(todayStr, academicForm.yearLevel));
    }

    setSavingAcademic(true);
    const { error } = await supabase.from('students').update(updatePayload).eq('id', student.id);
    setSavingAcademic(false);

    if (error) return showToast('Failed to update academic info: ' + error.message, 'error');

    const updatedStudent = { ...student, ...updatePayload };
    setStudents(students.map(s => (s.id === student.id ? updatedStudent : s)));
    setCurrentUser({ ...currentUser, ...updatePayload });
    showToast('Course and year level updated successfully!');
    closeAcademicModal();
  };

  const handleSendPasswordResetCode = async () => {
    if (!student?.email) return showToast('No email address available.', 'error');
    setSendingPwCode(true);
    setPwUserCode('');

    try {
      const { data: otpRes, error: otpErr } = await supabase.rpc('create_verification_otp', {
        p_email: student.email,
        p_purpose: 'reset_password',
      });
      if (otpErr || !otpRes?.success) {
        throw new Error(otpErr?.message || otpRes?.message || 'Failed to generate verification code.');
      }
      const code = otpRes.code;
      const templateParams = {
        to_email: student.email,
        to_name: student.firstname || student.name || 'Student',
        message: `Your password change verification code is: ${code} (expires in 10 minutes)`
      };
      await emailjs.send(
        import.meta.env.VITE_EMAILJS_SERVICE_ID || 'service_0r4tx49',
        import.meta.env.VITE_EMAILJS_TEMPLATE_ID || 'template_gk42m8r',
        templateParams,
        import.meta.env.VITE_EMAILJS_PUBLIC_KEY || 'hZ46URb2jaXrMXLME'
      );
      showToast(`Verification code sent to ${student.email}`);
      setShowPwVerifyModal(true);
    } catch (err) {
      showToast("Failed to send verification code: " + (err.text || err.message || JSON.stringify(err)), 'error');
      console.error(err);
    } finally {
      setSendingPwCode(false);
    }
  };

  const handleVerifyPasswordChangeCode = () => {
    if (!/^\d{6}$/.test(pwUserCode.trim())) return showToast('Please enter the 6-digit verification code.', 'error');
    setShowPwVerifyModal(false);
    setShowNewPwModal(true);
  };

  const handleSaveNewPassword = async () => {
    if (!pwForm.newPw || !pwForm.confirm) return showToast('Please fill all password fields.', 'error');
    if (pwForm.newPw !== pwForm.confirm) return showToast('New passwords do not match.', 'error');
    if (pwForm.newPw.length < 8) return showToast('Password must be at least 8 characters.', 'error');

    setChangingPw(true);
    const { data, error } = await supabase.rpc('verify_and_consume_otp', {
      p_email: student.email,
      p_purpose: 'reset_password',
      p_code: pwUserCode.trim(),
      p_student_id: null,
      p_new_password: pwForm.newPw,
    });
    setChangingPw(false);

    if (error) return showToast('Failed to update password: ' + error.message, 'error');
    if (!data?.success) {
      setShowNewPwModal(false);
      setShowPwVerifyModal(true);
      return showToast(data?.message || 'Invalid or expired verification code.', 'error');
    }

    showToast('Password changed successfully!', 'success');
    setShowNewPwModal(false);
    setPwGeneratedCode('');
    setPwUserCode('');
    setPwForm({ current: '', newPw: '', confirm: '' });
  };

  const handleChangePassword = async () => {
    if (!pwForm.current || !pwForm.newPw || !pwForm.confirm) return showToast('Please fill all password fields.', 'error');
    if (pwForm.newPw !== pwForm.confirm) return showToast('New passwords do not match.', 'error');
    if (pwForm.newPw.length < 8) return showToast('Password must be at least 8 characters.', 'error');
    if (pwForm.newPw === pwForm.current) return showToast('New password must be different from current password.', 'error');

    setChangingPw(true);
    const { data, error } = await supabase.rpc('verify_and_change_password', {
      p_role_type: currentUser?.roleType,
      p_user_id: String(student.id),
      p_current_password: pwForm.current,
      p_new_password: pwForm.newPw,
    });
    setChangingPw(false);

    if (error) return showToast('Failed to update password: ' + error.message, 'error');
    if (!data?.success) return showToast(data?.message || 'Current password is incorrect.', 'error');
    showToast('Password changed successfully!');
    closePwModal();
  };

  const handleChangeSecretKey = async () => {
    if (!keyForm.currentPassword || !keyForm.newKey) return showToast('Please fill all secret key fields.', 'error');
    setChangingKey(true);

    const { data, error } = await supabase.rpc('verify_and_change_secret_key', {
      p_role_type: currentUser?.roleType,
      p_user_id: String(student.id),
      p_current_password: keyForm.currentPassword,
      p_new_secret_key: keyForm.newKey,
    });
    setChangingKey(false);

    if (error) return showToast('Failed to update secret key: ' + error.message, 'error');
    if (!data?.success) return showToast(data?.message || 'Current password is incorrect.', 'error');
    showToast('Secret key changed successfully!');
    closeKeyModal();
  };

  // --- Wipe All Data: Password Modal State ---
  const [showWipeModal, setShowWipeModal] = useState(false);
  const [wipePassword, setWipePassword] = useState('');
  const [showWipePass, setShowWipePass] = useState(false);
  const [wiping, setWiping] = useState(false);

  const getStudentOfficeStatus = (student, office) => {
    if (!student || !student.office_clearances) return 'Pending';
    if (student.office_clearances[office]) return student.office_clearances[office];
    const scopedKey = Object.keys(student.office_clearances).find(k => k.endsWith(` ${office}`));
    if (scopedKey) return student.office_clearances[scopedKey];
    return 'Pending';
  };

  const exportBackupExcel = async (filePrefix = 'SVCI_Backup', extraLogEntry = null) => {
    const today = new Date().toISOString().split('T')[0];
    const formatTime = (ts) => {
      if (!ts) return '—';
      return new Date(ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
    };

    let studentsOk = false;
    let logsOk = false;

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

    await new Promise(r => setTimeout(r, 800));

    try {
      const { data: auditLogs, error: logsError } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false });

      if (logsError) throw new Error(logsError.message);

      const wb2 = XLSX.utils.book_new();
      const logHeaders = ['Date & Time', 'User Name', 'Role', 'Action', 'Details', 'IP Address', 'Device', 'Browser', 'OS'];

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
    if (!wipePassword.trim()) {
      showToast('Please enter your Super Admin password.', 'error');
      return;
    }

    setWiping(true);
    const { data: authRes, error: authErr } = await supabase.rpc('verify_super_admin_password', {
      p_admin_id: String(currentUser?.id || ''),
      p_password: wipePassword.trim(),
    });
    if (authErr || !authRes?.success) {
      setWiping(false);
      showToast(authErr?.message || authRes?.message || 'Incorrect password. Wipe was NOT performed.', 'error');
      return;
    }

    const backup = await exportBackupExcel('SVCI_PreWipe_Backup');
    if (!backup.ok) {
      setWiping(false);
      showToast('Backup export failed. Wipe was aborted to prevent data loss.', 'error');
      return;
    }

    const allIds = students.map(s => s.id);
    let hasDeleteError = false;
    for (let i = 0; i < allIds.length; i += 100) {
      const { error } = await supabase.from('students').delete().in('id', allIds.slice(i, i + 100));
      if (error) {
        hasDeleteError = true;
        console.error('Wipe batch delete failed:', error);
      }
    }

    if (hasDeleteError) {
      showToast('Some student records could not be deleted. Check the exported backup.', 'error');
    } else {
      setStudents([]);
      if (logAction) logAction(currentUser, 'System Wipe', `Permanently deleted all ${allIds.length} student accounts. Pre-wipe Excel backup was auto-exported.`);
      showToast('All student data wiped. Backup Excel exported successfully.', 'success');
    }

    setWiping(false);
    setShowWipeModal(false);
    setWipePassword('');
  };

  const studentDept = useMemo(() => (
    getDepartmentForCourse(student?.course, departments)
      || departments.find(d => (d.code || '').toLowerCase() === (student?.department || '').toLowerCase())
      || departments.find(d => (d.name || '').toLowerCase() === (student?.dept || '').toLowerCase())
  ), [student?.course, student?.department, student?.dept, departments]);

  let fields = [];
  let displayName = student?.name || '—';
  let subtitle = '';
  let highlights = [];

  if (isStudent) {

    const createdDate = student?.signup_date
      ? new Date(student.signup_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
      : '—';
    const remainingDays = getRemainingDays(student?.expiration_date);
    const remText = remainingDays !== null ? `${remainingDays} days` : '—';
    const statusValue = getAccountStatus(student);

    displayName = student?.name || (student?.firstname ? `${student.firstname} ${student.lastname}` : '—');
    subtitle = student?.email || student?.id || '';
    highlights = [
      { label: 'Status', value: statusValue, isStatus: true },
      { label: 'Time left', value: remText },
      { label: 'Year', value: student?.yearLevel || '—' },
    ];

    fields = [
      { label: 'Full name', value: displayName },
      { label: 'Student ID', value: student?.id || '—' },
      { label: 'Course', value: student?.course || '—' },
      { label: 'Year level', value: student?.yearLevel || '—' },
      { label: 'Department', value: studentDept?.name || 'Not assigned' },
      { label: 'Email', value: student?.email || '—' },
      { label: 'Member since', value: createdDate },
      { label: 'Account status', value: statusValue, isStatus: true },
      { label: 'Time remaining', value: remText },
    ];
  } else {
    const rawDeptCode = student?.dept_code || '';
    const staffDept = departments.find(d => (d.code || '').toLowerCase() === rawDeptCode.toLowerCase());
    const userDeptName = staffDept?.name || (rawDeptCode || 'Not assigned');

    displayName = student?.name || student?.email || '—';
    subtitle = student?.email || student?.id || '';
    highlights = [
      { label: 'Role', value: student?.role || '—' },
      { label: 'Office', value: student?.office || '—' },
      { label: 'Status', value: 'Active', isStatus: true },
    ];

    fields = [
      { label: 'Full name', value: displayName },
      { label: 'Account ID', value: student?.id || '—' },
      { label: 'Role', value: student?.role || '—' },
      { label: 'Office', value: student?.office || '—' },
      { label: 'Department', value: userDeptName },
      { label: 'Email', value: student?.email || '—' },
      { label: 'Account status', value: 'Active', isStatus: true },
    ];
  }

  const initials = (displayName !== '—' ? displayName : '?')
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <div className="w-full space-y-6 pb-10 animate-fade-in">
        {/* Profile header */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="h-1 bg-svci-navy dark:bg-blue-600" />
          <div className="p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-center gap-6">
              <div className="w-20 h-20 rounded-2xl bg-svci-navy dark:bg-blue-600 flex items-center justify-center text-white text-2xl font-bold shrink-0 shadow-md">
                {initials}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-3 mb-1">
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white truncate">{displayName}</h1>
                  <span className={`px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wide ${roleBadge[roleType] || roleBadge.Student}`}>
                    {roleType}
                  </span>
                </div>
                {subtitle && (
                  <p className="text-sm text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-3 md:justify-end">
                {highlights.map(item => (
                  <div
                    key={item.label}
                    className="px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700 min-w-[100px]"
                  >
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">{item.label}</p>
                    {item.isStatus ? (
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded text-xs font-bold ${statusClass(item.value)}`}>
                        {item.value}
                      </span>
                    ) : (
                      <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white truncate">{item.value}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Account details */}
          <Card className="xl:col-span-2 !p-0 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <UserIcon className="w-5 h-5 text-svci-navy dark:text-blue-400" />
              <h2 className="font-bold text-slate-900 dark:text-white">Account information</h2>
            </div>
            <dl className="px-6">
              {fields.map((f, i) => (
                <div
                  key={f.label}
                  className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-4 ${
                    i < fields.length - 1 ? 'border-b border-slate-100 dark:border-slate-800' : ''
                  }`}
                >
                  <dt className="text-sm text-slate-500 dark:text-slate-400">{f.label}</dt>
                  <dd className="text-sm font-semibold text-slate-900 dark:text-white sm:text-right break-words">
                    {f.isStatus ? (
                      <span className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-bold ${statusClass(f.value)}`}>
                        {f.value}
                      </span>
                    ) : f.label === 'Email' && isStudent ? (
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <span>{f.value}</span>
                        {student?.email_verified ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                            ✓ Verified
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                              ✕ Unverified
                            </span>
                            <button
                              type="button"
                              onClick={handleSendVerificationCode}
                              disabled={sendingCode}
                              className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition disabled:opacity-50"
                            >
                              {sendingCode ? 'Sending...' : 'Verify'}
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={handleOpenEditEmail}
                          disabled={sendingEmailChangeCode}
                          className="px-2 py-0.5 rounded border border-svci-navy/20 hover:border-svci-navy/40 text-svci-navy dark:border-blue-500/20 dark:hover:border-blue-500/40 dark:text-blue-400 text-xs font-bold transition disabled:opacity-50"
                        >
                          {sendingEmailChangeCode ? 'Sending...' : 'Edit'}
                        </button>
                      </div>
                    ) : (
                      f.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>

          <div className="space-y-6 h-fit xl:sticky xl:top-6">
          {isStudent && (
            <Card className="!p-0 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                <h2 className="font-bold text-slate-900 dark:text-white">Academic enrollment</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Update your course and year level</p>
              </div>
              <div className="p-4 space-y-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-slate-500 dark:text-slate-400">Course</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {courses.find(c => c.code === student?.course)?.name || student?.course || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-slate-500 dark:text-slate-400">Year level</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{student?.yearLevel || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-slate-500 dark:text-slate-400">Department</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">
                      {studentDept?.name || resolveStudentDeptCode(student, departments) || 'Not assigned'}
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400">
                  Official enrollment records (course, year level, and department) are managed by the Registrar. Contact an administrator if a correction is needed.
                </div>
              </div>
            </Card>
          )}

          {/* Security */}
          <Card className="!p-0 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-bold text-slate-900 dark:text-white">Security</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Manage your login credentials</p>
            </div>
            <div className="p-4 space-y-3">
              <button
                type="button"
                onClick={() => {
                  if (isStudent) {
                    if (!student?.email_verified) {
                      return showToast('Please verify your email address first before changing password.', 'error');
                    }
                    handleSendPasswordResetCode();
                  } else {
                    setShowPwModal(true);
                  }
                }}
                disabled={sendingPwCode}
                className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-svci-navy/30 dark:hover:border-blue-500/40 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition group text-left disabled:opacity-75 disabled:cursor-not-allowed"
              >
                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 group-hover:bg-svci-navy/10 dark:group-hover:bg-blue-900/30 flex items-center justify-center transition">
                  <KeyIcon className="w-5 h-5 text-slate-600 dark:text-slate-300 group-hover:text-svci-navy dark:group-hover:text-blue-400 transition" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 dark:text-white">Password</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Update your login password</p>
                </div>
                <span className="text-xs font-bold text-svci-navy dark:text-blue-400 shrink-0">
                  {sendingPwCode ? 'Sending...' : 'Change'}
                </span>
              </button>

              {hasSecretKey && (
                <button
                  type="button"
                  onClick={() => setShowKeyModal(true)}
                  className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-amber-500/30 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition group text-left"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 group-hover:bg-amber-500/10 flex items-center justify-center transition">
                    <ShieldIcon className="w-5 h-5 text-slate-600 dark:text-slate-300 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white">Secret key</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Used for clearance approvals</p>
                  </div>
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">Change</span>
                </button>
              )}
            </div>
          </Card>

          {currentUser?.role === 'Super Admin' && (
            <Card className="!p-0 overflow-hidden border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20">
              <div className="px-6 py-4 border-b border-rose-100 dark:border-rose-900/50 flex items-center gap-2">
                <AlertTriangleIcon className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                <h2 className="font-bold text-rose-700 dark:text-rose-400">Danger Zone</h2>
              </div>
              <div className="p-4">
                <button
                  type="button"
                  onClick={() => {
                    if (students.length === 0) return showToast("No students to wipe.", "error");
                    setWipePassword('');
                    setShowWipePass(false);
                    setShowWipeModal(true);
                  }}
                  className="w-full flex justify-center items-center gap-2 py-3 font-bold rounded-xl shadow-md transition bg-rose-600 hover:bg-rose-700 text-white text-sm"
                >
                  <AlertTriangleIcon className="w-4 h-4" /> Wipe All Student Data
                </button>
              </div>
            </Card>
          )}
          </div>
        </div>
      </div>

      <FormModal
        isOpen={showPwModal}
        onClose={closePwModal}
        title="Change Password"
        subtitle="Enter your current password and choose a new one."
        icon={KeyIcon}
        onCancel={closePwModal}
        onConfirm={handleChangePassword}
        confirmText={(changingPw || sendingPwCode) ? 'Saving…' : 'Save'}
        confirmDisabled={changingPw || sendingPwCode}
        loading={changingPw || sendingPwCode}
      >
        <div className="space-y-3">
          <input 
            type="password" 
            placeholder="Current password" 
            value={pwForm.current} 
            onChange={e => setPwForm({ ...pwForm, current: e.target.value })} 
            className={inputClass} 
            autoComplete="current-password"
            autoFocus 
          />
          <input 
            type="password" 
            placeholder="New password (min. 8 characters)" 
            value={pwForm.newPw} 
            onChange={e => setPwForm({ ...pwForm, newPw: e.target.value })} 
            className={inputClass} 
            autoComplete="new-password"
          />
          <input 
            type="password" 
            placeholder="Confirm new password" 
            value={pwForm.confirm} 
            onChange={e => setPwForm({ ...pwForm, confirm: e.target.value })} 
            className={inputClass} 
            autoComplete="new-password"
          />
        </div>
      </FormModal>

      <FormModal
        isOpen={showAcademicModal}
        onClose={closeAcademicModal}
        title="Update Course & Year Level"
        subtitle="Your department is assigned automatically based on your selected course."
        icon={BookIcon}
        onCancel={closeAcademicModal}
        onConfirm={handleSaveAcademic}
        confirmText={savingAcademic ? 'Saving…' : 'Save Changes'}
        confirmDisabled={savingAcademic || !academicForm.course || !academicForm.yearLevel}
        loading={savingAcademic}
      >
        <div className="space-y-4">
          <div>
            <label className={modalLabelClass}>Course</label>
            <select
              value={academicForm.course}
              onChange={e => setAcademicForm({ ...academicForm, course: e.target.value })}
              className={selectClass}
            >
              <option value="" disabled>Select course</option>
              {courses.map(c => (
                <option key={c.id || c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={modalLabelClass}>Year level</label>
            <select
              value={academicForm.yearLevel}
              onChange={e => setAcademicForm({ ...academicForm, yearLevel: e.target.value })}
              className={selectClass}
            >
              <option value="" disabled>Select year level</option>
              {yearLevels.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="rounded-2xl border border-blue-200/70 dark:border-blue-800/40 bg-gradient-to-br from-blue-50 via-white to-blue-50 dark:from-blue-950/30 dark:via-slate-900 dark:to-blue-950/20 p-4">
            <p className="text-xs font-black uppercase tracking-widest text-blue-700/80 dark:text-blue-400 mb-2">
              Assigned department
            </p>
            <p className="font-bold text-slate-800 dark:text-white">
              {previewDept?.name || (academicForm.course ? 'Unassigned' : 'Select a course first')}
            </p>
            {previewDept?.code && (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                Code: {previewDept.code}
              </p>
            )}
          </div>
        </div>
      </FormModal>

      <FormModal
        isOpen={showKeyModal}
        onClose={closeKeyModal}
        title="Change Secret Key"
        subtitle="Verify your password and set a new secret key."
        icon={ShieldIcon}
        onCancel={closeKeyModal}
        onConfirm={handleChangeSecretKey}
        confirmText={changingKey ? 'Saving…' : 'Save'}
        confirmDisabled={changingKey}
        loading={changingKey}
      >
        <div className="space-y-3">
          <input 
            type="password" 
            placeholder="Current password" 
            value={keyForm.currentPassword} 
            onChange={e => setKeyForm({ ...keyForm, currentPassword: e.target.value })} 
            className={inputClass} 
            autoComplete="current-password"
            autoFocus 
          />
          <input 
            type="text" 
            placeholder="New secret key" 
            value={keyForm.newKey} 
            onChange={e => setKeyForm({ ...keyForm, newKey: e.target.value })} 
            className={`${inputClass} font-mono`} 
            autoComplete="off"
          />
        </div>
      </FormModal>

      <FormModal
        isOpen={showVerifyModal}
        onClose={() => { if (!verifyingEmail) setShowVerifyModal(false); }}
        title="Verify Email Address"
        subtitle={`We sent a 6-digit verification code to ${student?.email}`}
        icon={UserIcon}
        onCancel={() => setShowVerifyModal(false)}
        onConfirm={handleVerifyEmail}
        confirmText={verifyingEmail ? 'Verifying…' : 'Verify & Complete'}
        confirmDisabled={verifyingEmail || userCode.trim().length !== 6}
        loading={verifyingEmail}
      >
        <div className="space-y-4">
          <div>
            <label className={modalLabelClass}>Enter 6-Digit Code</label>
            <input 
              type="text" 
              value={userCode} 
              onChange={e => setUserCode(e.target.value.replace(/\D/g, '').slice(0, 6))} 
              className={`${inputClass} text-center text-xl tracking-widest`} 
              placeholder="000000" 
              maxLength={6} 
              autoFocus 
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
            Didn't receive code? Check your spam folder or try verifying again.
          </p>
        </div>
      </FormModal>

      <FormModal
        isOpen={showPwVerifyModal}
        onClose={() => setShowPwVerifyModal(false)}
        title="Verify Password Change"
        subtitle={`We sent a 6-digit security code to ${student?.email}`}
        icon={KeyIcon}
        onCancel={() => setShowPwVerifyModal(false)}
        onConfirm={handleVerifyPasswordChangeCode}
        confirmText="Verify & Proceed"
        confirmDisabled={pwUserCode.trim().length !== 6}
      >
        <div className="space-y-4">
          <div className="bg-blue-50 dark:bg-blue-950/25 rounded-2xl p-4 border border-blue-100 dark:border-blue-900/40 text-center">
            <p className="text-sm font-bold text-blue-900 dark:text-blue-300">
              Security Action Required
            </p>
            <p className="text-xs text-blue-800 dark:text-blue-400 mt-1">
              Please enter the code sent to your email to authorize this password change.
            </p>
          </div>
          <div>
            <label className={modalLabelClass}>Enter 6-Digit Code</label>
            <input 
              type="text" 
              value={pwUserCode} 
              onChange={e => setPwUserCode(e.target.value.replace(/\D/g, '').slice(0, 6))} 
              className={`${inputClass} text-center text-xl tracking-widest`} 
              placeholder="000000" 
              maxLength={6} 
              autoFocus 
            />
          </div>
        </div>
      </FormModal>

      <FormModal
        isOpen={showNewPwModal}
        onClose={() => { if (!changingPw) setShowNewPwModal(false); }}
        title="Set New Password"
        subtitle="Choose a secure new password for your account."
        icon={KeyIcon}
        onCancel={() => setShowNewPwModal(false)}
        onConfirm={handleSaveNewPassword}
        confirmText={changingPw ? 'Saving…' : 'Update Password'}
        confirmDisabled={changingPw}
        loading={changingPw}
      >
        <div className="space-y-3">
          <input 
            type="password" 
            placeholder="New password (min. 8 characters)" 
            value={pwForm.newPw} 
            onChange={e => setPwForm({ ...pwForm, newPw: e.target.value })} 
            className={inputClass} 
            autoComplete="new-password"
            autoFocus 
          />
          <input 
            type="password" 
            placeholder="Confirm new password" 
            value={pwForm.confirm} 
            onChange={e => setPwForm({ ...pwForm, confirm: e.target.value })} 
            className={inputClass} 
            autoComplete="new-password"
          />
        </div>
      </FormModal>

      <FormModal
        isOpen={showEmailChangeVerifyModal}
        onClose={() => setShowEmailChangeVerifyModal(false)}
        title="Verify Email Change"
        subtitle={`We sent an authorization code to ${student?.email}`}
        icon={KeyIcon}
        onCancel={() => setShowEmailChangeVerifyModal(false)}
        onConfirm={handleVerifyEmailChangeCode}
        confirmText="Verify & Proceed"
        confirmDisabled={emailChangeUserCode.trim().length !== 6}
      >
        <div className="space-y-4">
          <div className="bg-blue-50 dark:bg-blue-950/25 rounded-2xl p-4 border border-blue-100 dark:border-blue-900/40 text-center">
            <p className="text-sm font-bold text-blue-900 dark:text-blue-300">
              Authorization Required
            </p>
            <p className="text-xs text-blue-800 dark:text-blue-400 mt-1">
              Please enter the code sent to your old email address to verify this change.
            </p>
          </div>
          <div>
            <label className={modalLabelClass}>Enter 6-Digit Code</label>
            <input 
              type="text" 
              value={emailChangeUserCode} 
              onChange={e => setEmailChangeUserCode(e.target.value.replace(/\D/g, '').slice(0, 6))} 
              className={`${inputClass} text-center text-xl tracking-widest`} 
              placeholder="000000" 
              maxLength={6} 
              autoFocus 
            />
          </div>
        </div>
      </FormModal>

      <FormModal
        isOpen={showEditEmailModal}
        onClose={() => { if (!updatingEmail) setShowEditEmailModal(false); }}
        title="Edit Email Address"
        subtitle="Enter your new email address. You will need to verify it after saving."
        icon={UserIcon}
        onCancel={() => setShowEditEmailModal(false)}
        onConfirm={handleSaveNewEmail}
        confirmText={updatingEmail ? 'Saving…' : 'Save Email'}
        confirmDisabled={updatingEmail}
        loading={updatingEmail}
      >
        <div className="space-y-4">
          <div>
            <label className={modalLabelClass}>New Email Address</label>
            <input 
              type="email" 
              value={emailChangeForm.newEmail} 
              onChange={e => setEmailChangeForm({ newEmail: e.target.value })} 
              className={inputClass} 
              placeholder="e.g. name@example.com" 
              autoComplete="off"
              autoFocus 
            />
          </div>
        </div>
      </FormModal>

      <FormModal
        isOpen={showWipeModal}
        onClose={() => { if (!wiping) { setShowWipeModal(false); setWipePassword(''); } }}
        title="Wipe All Student Data"
        subtitle="This action is permanent and irreversible."
        icon={AlertTriangleIcon}
        variant="danger"
        stopBackdropClose
        onCancel={() => { setShowWipeModal(false); setWipePassword(''); }}
        onConfirm={handleWipeConfirm}
        confirmText={wiping ? 'Exporting & Wiping…' : 'Export & Wipe Data'}
        confirmDisabled={wiping || !wipePassword.trim()}
        loading={wiping}
      >
        <div className="bg-rose-50 dark:bg-rose-950/25 rounded-2xl p-4 border border-rose-100 dark:border-rose-900/40">
          <p className="text-xs font-black uppercase tracking-widest text-rose-600 dark:text-rose-400 mb-3">What will happen</p>
          <div className="space-y-2.5">
            {[
              { icon: <FileTextIcon className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />, text: 'Export all student clearance statuses to Excel' },
              { icon: <FileTextIcon className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />, text: 'Export all system audit logs to Excel' },
              { icon: <Trash2Icon className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />, text: 'Permanently delete all student records' },
            ].map((step, i) => (
              <div key={i} className="flex items-start gap-3">
                {step.icon}
                <p className="text-sm text-slate-700 dark:text-slate-300 font-medium leading-snug">{step.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2">
            Super Admin Password
          </label>
          <div className="relative">
            <input
              type={showWipePass ? 'text' : 'password'}
              placeholder="Enter your password to confirm..."
              value={wipePassword}
              onChange={e => setWipePassword(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !wiping && wipePassword.trim() && handleWipeConfirm()}
              className="w-full p-4 pr-20 border-2 border-slate-200 dark:border-slate-700 focus:border-rose-500 dark:focus:border-rose-400 rounded-2xl bg-slate-50 dark:bg-slate-800 dark:text-white font-mono font-bold outline-none transition shadow-inner focus:ring-4 focus:ring-rose-500/15"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowWipePass(v => !v)}
              className="absolute right-5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 uppercase"
            >
              {showWipePass ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>
      </FormModal>
    </>
  );
};

export default StudentProfilePage;
