import React, { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DashboardIcon, StudentsIcon, CheckCircleIcon, AlertTriangleIcon, FileCheckIcon, ShieldIcon, UsersIcon, ArrowRightIcon } from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { getScopedOfficeName } from '../../utils/helpers';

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
  const userDeptCode = actualDeptCode.toLowerCase();

  const targetDept = departments.find(d => (d.code || '').toLowerCase() === userDeptCode);
  const userDeptName = (targetDept?.name || '').trim().toLowerCase();
  const assignedCourses = targetDept?.assignedCourses || [];

  let visibleStudents = isDeptSpecific
    ? students.filter(s => {
        const studentDept = (s.dept || '').trim().toLowerCase();
        if (studentDept === userDeptCode) return true;
        if (userDeptName && studentDept === userDeptName) return true;
        if (assignedCourses.length > 0 && assignedCourses.includes(s.course)) return true;
        return false;
      })
    : students;

  if (office === 'ROTC/CWTS') {
    visibleStudents = visibleStudents.filter(s => {
      const isFirstYear = (s.yearLevel || '').trim().toLowerCase().includes('1st') || (s.yearLevel || '').trim() === '1';
      return isFirstYear;
    });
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
    <div className="space-y-8 animate-fade-in pb-8">
      <div>
        <h2 className="text-3xl font-black text-slate-800 dark:text-white flex items-center gap-3">
          <DashboardIcon className="w-8 h-8 text-[#092B9C] dark:text-blue-500" />
          {getScopedOfficeName(currentUser?.office, actualDeptCode)} Validator Dashboard
        </h2>
        <p className="text-slate-500 dark:text-slate-400 mt-2">Welcome back, <strong className="text-slate-700 dark:text-slate-300">{currentUser?.name || currentUser?.email || 'Validator'}</strong>. Here is the real-time overview for your office.</p>
      </div>

      {!signingEnabled && (
        <div className="bg-amber-100 dark:bg-amber-900/30 border-l-4 border-amber-500 text-amber-800 dark:text-amber-400 p-5 rounded-r-2xl shadow-sm text-sm font-bold flex flex-col sm:flex-row items-start sm:items-center gap-4 animate-fade-in my-6">
          <AlertTriangleIcon className="w-8 h-8 shrink-0 animate-pulse" />
          <div className="flex flex-col">
            <span className="text-base uppercase tracking-widest font-black leading-none mb-1 text-amber-900 dark:text-amber-300">ATTENTION: Validation Restricted</span>
            <span className="opacity-90 font-medium">The Admin has temporarily deactivated clearance signing. Validation may be restricted at this time.</span>
          </div>
        </div>
      )}

      {isDeptSpecific && actualDeptCode && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border-l-4 border-blue-500 text-blue-800 dark:text-blue-300 p-5 rounded-r-2xl shadow-sm text-sm flex flex-col sm:flex-row items-start sm:items-center gap-4 animate-fade-in my-6">
          <FileCheckIcon className="w-8 h-8 shrink-0 text-blue-500" />
          <div className="flex flex-col">
            <span className="text-base uppercase tracking-widest font-black leading-none mb-1 text-blue-900 dark:text-blue-300">Department Scope Active</span>
            <span className="opacity-90 font-medium">Your validation queue is securely routed to the <strong>{actualDeptCode}</strong> department. You will only receive requests from students enrolled in this exact department.</span>
          </div>
        </div>
      )}

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="border-t-4 border-amber-500 relative overflow-hidden group">
          <div className="absolute -right-6 -top-6 text-amber-500/10 group-hover:scale-110 group-hover:rotate-12 transition-transform duration-500">
            <FileCheckIcon className="w-32 h-32" />
          </div>
          <div className="relative z-10">
            <h3 className="font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider text-xs">Pending Validations</h3>
            <p className="text-5xl font-black mt-2 text-slate-800 dark:text-white">{pendingValidations}</p>
            <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-2 bg-amber-50 dark:bg-amber-900/30 inline-block px-2 py-1 rounded-md">Action Required</p>
          </div>
        </Card>

        <Card className="border-t-4 border-emerald-500 relative overflow-hidden group">
          <div className="absolute -right-6 -top-6 text-emerald-500/10 group-hover:scale-110 group-hover:rotate-12 transition-transform duration-500">
            <CheckCircleIcon className="w-32 h-32" />
          </div>
          <div className="relative z-10">
            <h3 className="font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider text-xs">Approved Requirements</h3>
            <p className="text-5xl font-black mt-2 text-slate-800 dark:text-white">{approvedValidations}</p>
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-2 bg-emerald-50 dark:bg-emerald-900/30 inline-block px-2 py-1 rounded-md">Fully Processed</p>
          </div>
        </Card>

        <Card className="border-t-4 border-blue-500 relative overflow-hidden group">
          <div className="absolute -right-6 -top-6 text-blue-500/10 group-hover:scale-110 group-hover:rotate-12 transition-transform duration-500">
            <UsersIcon className="w-32 h-32" />
          </div>
          <div className="relative z-10">
            <h3 className="font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider text-xs">Total Assigned</h3>
            <p className="text-5xl font-black mt-2 text-slate-800 dark:text-white">{totalStudents}</p>
            <p className="text-xs font-bold text-blue-600 dark:text-blue-400 mt-2 bg-blue-50 dark:bg-blue-900/30 inline-block px-2 py-1 rounded-md">In Your Scope</p>
          </div>
        </Card>

        <Card className="border-t-4 border-purple-500 relative overflow-hidden group">
          <div className="absolute -right-6 -top-6 text-purple-500/10 group-hover:scale-110 group-hover:rotate-12 transition-transform duration-500">
            <DashboardIcon className="w-32 h-32" />
          </div>
          <div className="relative z-10">
            <h3 className="font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider text-xs">Completion Rate</h3>
            <p className="text-5xl font-black mt-2 text-slate-800 dark:text-white">{completionRate}%</p>
            <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full mt-3 overflow-hidden">
              <div className="bg-purple-500 h-full rounded-full transition-all duration-1000 ease-out" style={{ width: `${completionRate}%` }}></div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Action Queue */}
        <div className="lg:col-span-2">
          <Card className="h-full">
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-bold text-lg text-slate-800 dark:text-white flex items-center gap-2">
                <AlertTriangleIcon className="w-5 h-5 text-amber-500" />
                Priority Validation Queue
              </h3>
              <Link to="/students" className="text-xs font-bold text-[#092B9C] dark:text-blue-400 hover:underline flex items-center gap-1">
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
                {actionQueue.map((student, idx) => (
                  <div key={student.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-slate-100 dark:border-slate-700 hover:border-amber-200 dark:hover:border-amber-800/50 bg-white dark:bg-slate-800 hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:hover:shadow-[0_8px_30px_rgb(0,0,0,0.2)] transition-all group duration-300" style={{animationDelay: `${idx * 100}ms`}}>
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-100 to-amber-200 dark:from-amber-900/40 dark:to-amber-800/40 text-amber-700 dark:text-amber-400 flex items-center justify-center font-black text-sm shrink-0 border border-amber-200 dark:border-amber-700 shadow-inner">
                        {(student.firstname?.[0] || student.name?.[0] || '')}{(student.lastname?.[0] || '')}
                      </div>
                      <div>
                        <h4 className="font-bold text-base text-slate-800 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                          {student.name || `${student.firstname} ${student.lastname}`}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700/50 px-2 py-0.5 rounded-md">{student.id}</span>
                          <span className="text-[10px] font-bold text-slate-300 dark:text-slate-600">•</span>
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{student.course} - {student.yearLevel}</span>
                        </div>
                      </div>
                    </div>
                    <Link to="/students" className="mt-4 sm:mt-0 px-5 py-2.5 bg-slate-50 dark:bg-slate-700/50 hover:bg-amber-500 hover:text-white dark:hover:bg-amber-500 text-slate-700 dark:text-slate-300 text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-sm hover:shadow-md text-center flex items-center justify-center gap-2 group-hover:scale-105 active:scale-95 duration-200">
                      Validate <ArrowRightIcon className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Quick Links / Info */}
        <div className="space-y-6">
          <Card className="shadow-[0_10px_40px_rgba(0,0,0,0.04)] dark:shadow-[0_10px_40px_rgba(0,0,0,0.2)]">
            <h3 className="font-black text-lg text-slate-800 dark:text-white mb-5 uppercase tracking-widest text-xs">Quick Links</h3>
            <div className="space-y-3">
              <Link to="/students" className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 border border-slate-100 dark:border-slate-700 hover:border-emerald-200 dark:hover:border-emerald-800/50 transition-all group duration-300">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform duration-300 border border-slate-100 dark:border-slate-600">
                    <StudentsIcon className="w-5 h-5"/>
                  </div>
                  <span className="font-bold text-sm text-slate-700 dark:text-slate-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">Start Validating</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-white dark:bg-slate-800 flex items-center justify-center shadow-sm border border-slate-100 dark:border-slate-700 group-hover:bg-emerald-600 group-hover:border-emerald-600 transition-colors">
                  <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
                </div>
              </Link>
            </div>
          </Card>
          
          <Card className="relative overflow-hidden group border-0 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.2)] bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8">
            {/* Elegant side accent */}
            <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-emerald-400 to-teal-600 rounded-l-3xl"></div>

            <div className="relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-6">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-inner border border-emerald-100 dark:border-emerald-800/30 group-hover:scale-110 transition-transform duration-500">
                  <ShieldIcon className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-black text-xl text-slate-800 dark:text-white tracking-tight mb-2">Validation Protocol</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
                    Carefully review all submitted documents from students before granting your validation approval. Ensure they meet all office standards.
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default ValidatorDashboardPage;
