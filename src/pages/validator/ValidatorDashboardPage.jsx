import React, { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DashboardIcon, StudentsIcon, CheckCircleIcon, AlertTriangleIcon, FileCheckIcon, ShieldIcon, UsersIcon, ArrowRightIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { getScopedOfficeName, isStudentInDepartmentScope, isFirstYearStudent } from '../../utils/helpers';

const normalizeOfficeName = (office) => {
  if (!office) return '';
  return office
    .replace(/^Department /, 'Dept. ')
    .replace(/^Dept\.? /, 'Dept. ')
    .trim();
};

const ValidatorDashboardPage = () => {
  const { currentUser, students, signingEnabled, departments, validators } = useContext(AppContext);
  const navigate = useNavigate();

  const rawSessionOffice = currentUser?.office || '';
  const liveValidatorRecord = validators?.find(v => v.id === currentUser?.id);
  const office = liveValidatorRecord?.office || rawSessionOffice;
  const legacyOffice = normalizeOfficeName(rawSessionOffice);

  const actualDeptCode = (currentUser?.dept_code || '').trim();
  const isDeptSpecific = !!actualDeptCode;

  let visibleStudents = isDeptSpecific
    ? students.filter(s => isStudentInDepartmentScope(s, actualDeptCode, departments))
    : students;

  if (office === 'ROTC/CWTS') {
    visibleStudents = visibleStudents.filter(s => isFirstYearStudent(s.yearLevel || s.year_level));
  }

  const getValidationStatus = (s) =>
    s.requirement_approvals?.[office] ||
    s.requirement_approvals?.[rawSessionOffice] ||
    s.requirement_approvals?.[legacyOffice] ||
    'Pending';

  const pendingStudents = visibleStudents.filter(s => getValidationStatus(s) === 'Pending');

  const approvedStudents = visibleStudents.filter(s => getValidationStatus(s) === 'Approved');

  const pendingValidations = pendingStudents.length;
  const approvedValidations = approvedStudents.length;
  const totalStudents = visibleStudents.length;
  const completionRate = totalStudents === 0 ? 0 : Math.round((approvedValidations / totalStudents) * 100);

  // Quick Action Queue (Top 5 Pending)
  const actionQueue = pendingStudents.slice(0, 5);

  return (
    <div className="space-y-6 animate-fade-in pb-8">
      <div>
        <h2 className="font-academic text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
          <DashboardIcon className="w-7 h-7 text-svci-navy dark:text-blue-400 shrink-0" />
          {getScopedOfficeName(currentUser?.office, actualDeptCode)} Validator Dashboard
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Welcome back, <strong className="text-slate-700 dark:text-slate-200">{currentUser?.name || currentUser?.email || 'Validator'}</strong>. Real-time validation overview for your office.</p>
      </div>

      {!signingEnabled && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 border-l-4 border-l-amber-500 text-amber-900 dark:text-amber-300 p-4 rounded-xl text-sm flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <AlertTriangleIcon className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold text-amber-900 dark:text-amber-200">Validation Restricted</p>
            <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-0.5">The Admin has temporarily disabled clearance signing. Validation may be restricted at this time.</p>
          </div>
        </div>
      )}

      {isDeptSpecific && actualDeptCode && (
        <div className="bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200/80 dark:border-blue-800/50 border-l-4 border-l-svci-navy text-slate-800 dark:text-blue-200 p-4 rounded-xl text-sm flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <FileCheckIcon className="w-5 h-5 shrink-0 text-svci-navy dark:text-blue-400" />
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">Department Scope: {actualDeptCode}</p>
            <p className="text-xs text-slate-600 dark:text-blue-200/80 mt-0.5">Your validation queue is routed strictly to students enrolled in the <strong>{actualDeptCode}</strong> department.</p>
          </div>
        </div>
      )}

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="!p-5 border-t-2 border-t-amber-500">
          <p className="font-semibold text-slate-600 dark:text-slate-400 text-xs">Pending Validations</p>
          <p className="text-3xl font-bold mt-2 text-slate-900 dark:text-white tabular-nums">{pendingValidations}</p>
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400 mt-1.5">Action required</p>
        </Card>

        <Card className="!p-5 border-t-2 border-t-emerald-600">
          <p className="font-semibold text-slate-600 dark:text-slate-400 text-xs">Approved Requirements</p>
          <p className="text-3xl font-bold mt-2 text-slate-900 dark:text-white tabular-nums">{approvedValidations}</p>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mt-1.5">Fully processed</p>
        </Card>

        <Card className="!p-5 border-t-2 border-t-svci-navy">
          <p className="font-semibold text-slate-600 dark:text-slate-400 text-xs">Total Assigned</p>
          <p className="text-3xl font-bold mt-2 text-slate-900 dark:text-white tabular-nums">{totalStudents}</p>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1.5">In your scope</p>
        </Card>

        <Card className="!p-5 border-t-2 border-t-svci-gold">
          <p className="font-semibold text-slate-600 dark:text-slate-400 text-xs">Completion Rate</p>
          <p className="text-3xl font-bold mt-2 text-slate-900 dark:text-white tabular-nums">{completionRate}%</p>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full mt-2.5 overflow-hidden">
            <div className="bg-svci-navy dark:bg-blue-500 h-full rounded-full origin-left transition-transform duration-300" style={{ transform: `scaleX(${completionRate / 100})` }} />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Action Queue */}
        <div className="lg:col-span-2">
          <Card className="h-full">
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangleIcon className="w-4 h-4 text-amber-500" />
                Priority Validation Queue
              </h3>
              <Link to="/students" className="text-xs font-semibold text-svci-navy dark:text-blue-400 hover:underline flex items-center gap-1">
                View All <ArrowRightIcon className="w-3 h-3" />
              </Link>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-700">
              <strong className="text-slate-700 dark:text-slate-300">How it works:</strong> This queue automatically displays up to 5 students who are currently marked as <strong className="text-amber-600 dark:text-amber-400">Pending</strong> for validation. Once you review and approve their documents, they will be removed from this list.
            </p>
            
            {actionQueue.length === 0 ? (
              <div className="text-center py-12 px-4 bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                <CheckCircleIcon className="w-12 h-12 text-emerald-400 mx-auto mb-3 opacity-50" />
                <h4 className="text-slate-700 dark:text-slate-300 font-bold mb-1">You're all caught up!</h4>
                <p className="text-sm text-slate-500 dark:text-slate-400">There are no pending student validations in your priority queue.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {actionQueue.map((student) => (
                  <div key={student.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-slate-200/80 dark:border-slate-700 hover:border-amber-300 dark:hover:border-amber-800/60 bg-white dark:bg-slate-800/70 transition-colors group">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 flex items-center justify-center font-bold text-sm shrink-0 border border-amber-200 dark:border-amber-800/60">
                        {(student.firstname?.[0] || student.name?.[0] || '')}{(student.lastname?.[0] || '')}
                      </div>
                      <div>
                        <h4 className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-svci-navy dark:group-hover:text-blue-400 transition-colors">
                          {student.name || `${student.firstname} ${student.lastname}`}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-700/60 px-2 py-0.5 rounded">{student.id}</span>
                          <span className="text-xs text-slate-400 dark:text-slate-600">&middot;</span>
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{student.course} &ndash; {student.yearLevel}</span>
                        </div>
                      </div>
                    </div>
                    <Link to={`/students?search=${encodeURIComponent(student.id)}`} className="mt-3 sm:mt-0 px-4 py-2 bg-slate-100 dark:bg-slate-700/60 hover:bg-svci-navy hover:text-white dark:hover:bg-svci-navy text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors text-center flex items-center justify-center gap-1.5">
                      Validate <ArrowRightIcon className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Quick Links / Info */}
        <div className="space-y-6">
          <Card>
            <h3 className="font-semibold text-base text-slate-900 dark:text-white mb-4">Quick Links</h3>
            <div className="space-y-2.5">
              <Link to="/students" className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-emerald-50/70 dark:hover:bg-emerald-900/20 border border-slate-200/70 dark:border-slate-700 hover:border-emerald-200 dark:hover:border-emerald-800/60 transition-colors group">
                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-slate-200/80 dark:border-slate-600">
                    <StudentsIcon className="w-4 h-4"/>
                  </div>
                  <span className="font-semibold text-sm text-slate-700 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">Start Validating</span>
                </div>
                <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors" />
              </Link>
            </div>
          </Card>
          
          <Card className="relative overflow-hidden border-l-4 border-l-emerald-600">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-100 dark:border-emerald-800/30">
                <ShieldIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-base text-slate-900 dark:text-white mb-1.5">Validation Protocol</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Carefully review all submitted documents from students before granting your validation approval. Ensure they meet all office standards.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default ValidatorDashboardPage;
