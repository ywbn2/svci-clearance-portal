import React, { useState, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import logoImg from '../../assets/logo.png';
import { AuthPageSkeleton } from '../../components/Skeleton';
import { YEAR_DAYS, computeExpirationDate } from '../../utils/helpers';
import bcrypt from 'bcryptjs';

const SignupPage = () => {
  const { darkMode, courses, departments, students, setStudents, yearLevels, currentUser, eligibleStudents, offices, isInitialized } = useContext(AppContext);
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    id: '', firstname: '', middlename: '', lastname: '', gender: '', yearLevel: '', course: '', email: '', password: ''
  });

  useEffect(() => {
    if (currentUser) {
      navigate('/', { replace: true });
    }
  }, [currentUser, navigate]);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const getDepartmentForCourse = (selectedCourse) => {
    const dept = departments.find(d => d.assignedCourses && d.assignedCourses.includes(selectedCourse));
    return dept ? dept.code : 'Unassigned';
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    if (!formData.id || !formData.firstname || !formData.lastname || !formData.yearLevel || !formData.course || !formData.email || !formData.password) {
      return setError("Please fill in all required fields (including Year Level).");
    }
    if (formData.password.length < 8) {
      return setError("Password must be at least 8 characters long.");
    }

    const trimmedId = formData.id.trim();
    const emailToUse = formData.email.trim().toLowerCase();
    
    setIsLoading(true);
    setError('');

    // Step 1: Query the database immediately to check if School ID or Email is already registered
    const { data: existingAccounts, error: checkError } = await supabase
      .from('students')
      .select('id, email, signup_date')
      .or(`id.eq.${trimmedId},email.eq.${emailToUse}`);

    if (checkError) {
      setIsLoading(false);
      return setError("Error checking existing accounts. Please try again later.");
    }

    if (existingAccounts && existingAccounts.length > 0) {
      // Check if the school ID matched
      const idMatch = existingAccounts.find(s => s.id === trimmedId && s.signup_date);
      if (idMatch) {
        setIsLoading(false);
        return setError("This School ID already has a registered account. Please log in instead.");
      }
      
      // Check if the email matched
      const emailMatch = existingAccounts.find(s => s.email && s.email.toLowerCase() === emailToUse);
      if (emailMatch) {
        setIsLoading(false);
        return setError("This email is already registered to another account. Please use a different email.");
      }
    }

    // Step 2: Check if School ID is in the pre-approved registry (query DB directly so newly added IDs work immediately)
    const inputId = String(formData.id || '').trim().toLowerCase();
    let preRegisteredStudent = eligibleStudents.find(s => 
      String(s.school_id || '').trim().toLowerCase() === inputId
    );
    if (!preRegisteredStudent) {
      const { data: liveMatch } = await supabase
        .from('eligible_students')
        .select('school_id, firstname, lastname')
        .ilike('school_id', trimmedId)
        .maybeSingle();
      if (liveMatch) preRegisteredStudent = liveMatch;
    }
    
    if (!preRegisteredStudent) {
      setIsLoading(false);
      return setError("This School ID is not in the registry. Please contact the administrator.");
    }
    
    // Step 3: Strict Name Verification against registry (with robust string conversion)
    const regFirst = String(preRegisteredStudent.firstname || '').toLowerCase().trim();
    const regLast = String(preRegisteredStudent.lastname || '').toLowerCase().trim();
    const formFirst = String(formData.firstname || '').toLowerCase().trim();
    const formLast = String(formData.lastname || '').toLowerCase().trim();

    if (regFirst !== formFirst || regLast !== formLast) {
      setIsLoading(false);
      return setError("The School ID and Name do not match our authorized registry. Please verify your details.");
    }

    const assignedDept = getDepartmentForCourse(formData.course);
    const fullName = `${formData.firstname} ${formData.middlename} ${formData.lastname}`.replace(/\s+/g, ' ').trim();

    const signupDate = new Date().toISOString().split('T')[0];
    const expirationDate = computeExpirationDate(signupDate, formData.yearLevel);

    // Build initial clearances for all offices
    const initialClearances = {};
    (offices || []).forEach(o => { initialClearances[o] = 'Pending'; });

    // Single atomic insert — all fields including dept, office_clearances, and email_verified
    const insertData = {
      id: formData.id.trim(),
      name: fullName,
      firstname: formData.firstname.trim(),
      middlename: formData.middlename.trim() || null,
      lastname: formData.lastname.trim(),
      gender: formData.gender || null,
      yearLevel: formData.yearLevel,
      course: formData.course,
      dept: assignedDept,
      email: emailToUse,
      password: bcrypt.hashSync(formData.password, 10),
      signup_date: signupDate,
      expiration_date: expirationDate,
      account_status: 'Active',
      status: 'PENDING',
      email_verified: false,
      ...(Object.keys(initialClearances).length > 0 ? { office_clearances: initialClearances } : {}),
    };

    const { error: dbError } = await supabase.from('students').insert(insertData);

    if (dbError) {
      setIsLoading(false);
      // If the database rejects it due to a unique constraint violation, show a specific error
      if (dbError.code === '23505') {
        return setError("An account with this School ID already exists in the database. Please log in.");
      }
      return setError("Registration failed: " + dbError.message);
    }

    setIsLoading(false);
    const fullInsertData = { ...insertData };

    if (typeof setStudents === 'function') {
      setStudents(prev => {
        const arr = Array.isArray(prev) ? prev : [];
        const exists = arr.findIndex(s => s.id === formData.id);
        if (exists > -1) {
          const copy = [...arr];
          copy[exists] = { ...copy[exists], ...fullInsertData };
          return copy;
        }
        return [...arr, fullInsertData];
      });
    }
    setSuccess(true);
    setTimeout(() => navigate('/login'), 2500);
  };

  if (!isInitialized) return <AuthPageSkeleton extended />;

  return (
    <div className={`min-h-screen flex items-center justify-center bg-svci-canvas dark:bg-svci-canvas-dark p-4 transition-colors py-10 overflow-y-auto ${darkMode ? 'dark' : ''}`}>
      <Card className="w-full max-w-2xl relative">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="p-1.5 rounded-full bg-svci-navy/10 dark:bg-white/5 ring-1 ring-svci-gold/50 mb-3">
            <img src={logoImg} alt="SVCI Crest" className="w-12 h-12 object-contain" />
          </div>
          <p className="text-xs font-semibold text-svci-navy dark:text-svci-gold-light">Saint Vincent&apos;s College Incorporated</p>
          <h2 className="font-academic text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">Student Registration</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Create your official clearance portal account</p>
        </div>

        {error && <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 px-4 py-3 rounded-xl text-sm font-medium mb-5">{error}</div>}
        {success && <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 px-4 py-3 rounded-xl text-sm font-medium mb-5">Registration successful! Redirecting to login…</div>}

        <form onSubmit={handleSignup} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Student ID (School ID) <span className="text-rose-500">*</span></label>
              <input type="text" value={formData.id} onChange={e => setFormData({ ...formData, id: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="e.g. 2024-0001" required />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">First Name <span className="text-rose-500">*</span></label>
              <input type="text" value={formData.firstname} onChange={e => setFormData({ ...formData, firstname: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="First Name" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Last Name <span className="text-rose-500">*</span></label>
              <input type="text" value={formData.lastname} onChange={e => setFormData({ ...formData, lastname: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="Last Name" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Middle Name <span className="text-slate-400 font-normal">(Optional)</span></label>
              <input type="text" value={formData.middlename} onChange={e => setFormData({ ...formData, middlename: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="Middle Name" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Gender</label>
              <select value={formData.gender} onChange={e => setFormData({ ...formData, gender: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors">
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Year Level <span className="text-rose-500">*</span></label>
              <select value={formData.yearLevel} onChange={e => setFormData({ ...formData, yearLevel: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" required>
                <option value="" disabled>Select Year</option>
                {yearLevels.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </div>

          <div className="border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Academic Course <span className="text-rose-500">*</span></label>
            <select value={formData.course} onChange={e => setFormData({ ...formData, course: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" required>
              <option value="" disabled>Select your course</option>
              {courses.map(c => <option key={c.id} value={c.code}>{c.name} ({c.code})</option>)}
            </select>
            {formData.course && (
              <p className="text-xs font-semibold mt-2 text-emerald-700 dark:text-emerald-400">
                Assigned department: {getDepartmentForCourse(formData.course)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Email <span className="text-slate-500 dark:text-slate-400 font-normal">(for password resets)</span> <span className="text-rose-500">*</span></label>
              <input type="email" name="email" autoComplete="email" spellCheck={false} value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="you@example.com" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Password <span className="text-rose-500">*</span></label>
              <input type="password" name="new-password" autoComplete="new-password" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="At least 8 characters" required />
            </div>
          </div>

          <button type="submit" disabled={isLoading} className="w-full py-3 bg-svci-navy hover:bg-svci-navy-hover text-white font-semibold text-sm rounded-xl shadow-sm transition-colors mt-2 disabled:opacity-50 cursor-pointer">
            {isLoading ? 'Processing…' : 'Complete Registration'}
          </button>
        </form>
        <div className="text-center mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400">
          Already have an account? <Link to="/login" className="text-svci-navy dark:text-blue-400 font-semibold hover:underline">Sign In</Link>
        </div>
      </Card>
    </div>
  );
};

export default SignupPage;
