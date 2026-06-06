import React, { useState, useContext, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import { BookIcon, KeyIcon, ShieldIcon, UserIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card, FormModal, modalLabelClass } from '../../components/Navigation';
import { computeExpirationDate, getAccountStatus, getDepartmentForCourse, getRemainingDays, resolveStudentDeptCode } from '../../utils/helpers';
import bcrypt from 'bcryptjs';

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
  'w-full px-3 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]/20 focus:border-[#092B9C] dark:focus:border-blue-500';

const selectClass =
  'w-full px-3 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]/20 focus:border-[#092B9C] dark:focus:border-blue-500';

const StudentProfilePage = () => {
  const { currentUser, setCurrentUser, students, setStudents, courses, departments, yearLevels, showToast } = useContext(AppContext);
  const isStudent = currentUser?.roleType === 'Student';
  const student = isStudent ? (students.find(s => s.id === currentUser?.id) || currentUser) : currentUser;

  const [pwForm, setPwForm] = useState({ current: '', newPw: '', confirm: '' });
  const [showPwModal, setShowPwModal] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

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
      const baseDate = student?.signup_date || new Date().toISOString().split('T')[0];
      updatePayload.expiration_date = computeExpirationDate(baseDate, academicForm.yearLevel);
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

  const handleChangePassword = async () => {
    if (!pwForm.current || !pwForm.newPw || !pwForm.confirm) return showToast('Please fill all password fields.', 'error');
    if (pwForm.newPw !== pwForm.confirm) return showToast('New passwords do not match.', 'error');
    if (pwForm.newPw.length < 8) return showToast('Password must be at least 8 characters.', 'error');
    if (!bcrypt.compareSync(pwForm.current, student?.password || '')) return showToast('Current password is incorrect.', 'error');
    setChangingPw(true);

    const table = isStudent ? 'students'
      : isSignatory ? 'signatories'
      : isValidator ? 'validators'
      : 'admin_users';

    const hashedPassword = bcrypt.hashSync(pwForm.newPw, 10);
    const { error } = await supabase.from(table).update({ password: hashedPassword }).eq('id', student.id);
    setChangingPw(false);
    if (error) return showToast('Failed to update password: ' + error.message, 'error');
    setCurrentUser({ ...currentUser, password: hashedPassword });
    showToast('Password changed successfully!');
    closePwModal();
  };

  const handleChangeSecretKey = async () => {
    if (!keyForm.currentPassword || !keyForm.newKey) return showToast('Please fill all secret key fields.', 'error');
    if (!bcrypt.compareSync(keyForm.currentPassword, student?.password || '')) return showToast('Current password is incorrect.', 'error');
    setChangingKey(true);

    const table = isSignatory ? 'signatories' : 'validators';
    const hashedKey = bcrypt.hashSync(keyForm.newKey, 10);
    const { error } = await supabase.from(table).update({ secret_key: hashedKey }).eq('id', student.id);
    setChangingKey(false);
    if (error) return showToast('Failed to update secret key: ' + error.message, 'error');
    setCurrentUser({ ...currentUser, secret_key: hashedKey });
    showToast('Secret key changed successfully!');
    closeKeyModal();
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
          <div className="h-1 bg-[#092B9C] dark:bg-blue-600" />
          <div className="p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-center gap-6">
              <div className="w-20 h-20 rounded-2xl bg-[#092B9C] dark:bg-blue-600 flex items-center justify-center text-white text-2xl font-bold shrink-0 shadow-md">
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
              <UserIcon className="w-5 h-5 text-[#092B9C] dark:text-blue-400" />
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
                <button
                  type="button"
                  onClick={openAcademicModal}
                  className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#092B9C]/30 dark:hover:border-blue-500/40 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition group text-left"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 group-hover:bg-[#092B9C]/10 dark:group-hover:bg-blue-900/30 flex items-center justify-center transition">
                    <BookIcon className="w-5 h-5 text-slate-600 dark:text-slate-300 group-hover:text-[#092B9C] dark:group-hover:text-blue-400 transition" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white">Course & year level</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Department updates automatically with your course</p>
                  </div>
                  <span className="text-xs font-bold text-[#092B9C] dark:text-blue-400 shrink-0">Update</span>
                </button>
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
                onClick={() => setShowPwModal(true)}
                className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#092B9C]/30 dark:hover:border-blue-500/40 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition group text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 group-hover:bg-[#092B9C]/10 dark:group-hover:bg-blue-900/30 flex items-center justify-center transition">
                  <KeyIcon className="w-5 h-5 text-slate-600 dark:text-slate-300 group-hover:text-[#092B9C] dark:group-hover:text-blue-400 transition" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 dark:text-white">Password</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Update your login password</p>
                </div>
                <span className="text-xs font-bold text-[#092B9C] dark:text-blue-400 shrink-0">Change</span>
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
        confirmText={changingPw ? 'Saving…' : 'Save'}
        confirmDisabled={changingPw}
        loading={changingPw}
      >
        <div className="space-y-3">
          <input type="password" placeholder="Current password" value={pwForm.current} onChange={e => setPwForm({ ...pwForm, current: e.target.value })} className={inputClass} autoFocus />
          <input type="password" placeholder="New password (min. 8 characters)" value={pwForm.newPw} onChange={e => setPwForm({ ...pwForm, newPw: e.target.value })} className={inputClass} />
          <input type="password" placeholder="Confirm new password" value={pwForm.confirm} onChange={e => setPwForm({ ...pwForm, confirm: e.target.value })} className={inputClass} />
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
          <input type="password" placeholder="Current password" value={keyForm.currentPassword} onChange={e => setKeyForm({ ...keyForm, currentPassword: e.target.value })} className={inputClass} autoFocus />
          <input type="text" placeholder="New secret key" value={keyForm.newKey} onChange={e => setKeyForm({ ...keyForm, newKey: e.target.value })} className={`${inputClass} font-mono`} />
        </div>
      </FormModal>
    </>
  );
};

export default StudentProfilePage;
