import React, { useState, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppContext } from '../../context/AppContext';
import { EyeIcon, EyeOffIcon } from '../../icons';
import { Card } from '../../components/Navigation';
import { AuthPageSkeleton } from '../../components/Skeleton';
import { getAccountStatus } from '../../utils/helpers';
import { supabase } from '../../supabaseClient';
import bcrypt from 'bcryptjs';

const LoginPage = () => {
  const { adminUsers, signatories, validators, students, setCurrentUser, currentUser, darkMode, isInitialized } = useContext(AppContext);
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (currentUser) {
      navigate('/', { replace: true });
    }
  }, [currentUser, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) return setError("Please fill all fields");
    setIsLoading(true);
    setError('');

    let user = null;
    let roleType = '';

    // 1. Check Admin accounts
    let { data: admin } = await supabase.from('admin_users').select('*').eq('email', email).maybeSingle();
    if (admin && admin.password && bcrypt.compareSync(password, admin.password)) { user = admin; roleType = 'Admin'; }

    // 2. Check Validators
    if (!user) {
      let { data: val } = await supabase.from('validators').select('*').eq('email', email).maybeSingle();
      if (val && val.password && bcrypt.compareSync(password, val.password)) {
        if (val.active === false) {
          setIsLoading(false);
          return setError('Your validator account has been deactivated. Please contact the administrator.');
        }
        user = val; roleType = 'Validator';
      }
    }

    // 3. Check Signatories
    if (!user) {
      let { data: sig } = await supabase.from('signatories').select('*').eq('email', email).maybeSingle();
      if (sig && sig.password && bcrypt.compareSync(password, sig.password)) { user = sig; roleType = 'Signatory'; }
    }

    // 4. Check Students
    if (!user) {
      let { data: student } = await supabase.from('students').select('*').eq('id', email).maybeSingle();
      if (student && student.password && bcrypt.compareSync(password, student.password)) {
        const acctStatus = getAccountStatus(student);
        if (acctStatus === 'Deactivated' || acctStatus === 'Expired') {
          setIsLoading(false);
          return setError(`Your account has been ${acctStatus.toLowerCase()}. Please contact the administrator.`);
        }
        user = student; roleType = 'Student';
      }
    }

    if (user) {
      setIsLoading(false);
      const userSession = { ...user, roleType };
      localStorage.setItem('portal_session', JSON.stringify(userSession));
      sessionStorage.setItem('portal_temp_pass', password);
      setCurrentUser(userSession);
      // Force page reload so AppContext fetches the privileged data arrays
      window.location.href = '/';
      return;
    }

    setIsLoading(false);
    setError("Invalid ID or password. Please check your credentials and try again.");
  };

  if (!isInitialized) return <AuthPageSkeleton />;

  return (
    <div className={`min-h-screen flex items-center justify-center bg-slate-50/50 dark:bg-[#0a0f1c] p-4 transition-colors ${darkMode ? 'dark' : ''}`}>
      <Card className="w-full max-w-md shadow-[0_20px_50px_rgba(9,43,156,0.05)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)] border border-slate-200/50 dark:border-slate-800/50 relative overflow-hidden">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-black tracking-wider text-slate-800 dark:text-white">CLEARANCE <span className="text-[#092B9C] dark:text-blue-500">PORTAL</span></h1>
          <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium">Log in to access your dashboard</p>
        </div>
        {error && <div className="bg-rose-100 text-rose-700 p-3 rounded-lg text-sm font-bold mb-4">{error}</div>}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">School ID / Email</label>
            <input type="text" value={email} onChange={e=>setEmail(e.target.value)} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 dark:text-white focus:ring-2 focus:ring-[#092B9C] outline-none transition" placeholder="Student ID or email address" />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Password</label>
            <div className="relative">
              <input type={showPassword ? "text" : "password"} value={password} onChange={e=>setPassword(e.target.value)} className="w-full p-3 pr-12 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 dark:text-white focus:ring-2 focus:ring-[#092B9C] outline-none transition" placeholder="••••••••" />
              <button 
                type="button" 
                onMouseDown={() => setShowPassword(true)}
                onMouseUp={() => setShowPassword(false)}
                onMouseLeave={() => setShowPassword(false)}
                onTouchStart={(e) => { e.preventDefault(); setShowPassword(true); }}
                onTouchEnd={() => setShowPassword(false)}
                onContextMenu={(e) => e.preventDefault()}
                className="absolute right-4 top-3.5 text-slate-500 hover:text-[#092B9C] dark:text-slate-400 dark:hover:text-blue-400 select-none cursor-pointer"
              >
                {showPassword ? <EyeOffIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
              </button>
            </div>
          </div>
          <button type="submit" disabled={isLoading} className="w-full py-3 bg-[#092B9C] hover:bg-blue-800 text-white font-bold rounded-xl shadow-md transition mt-4 disabled:opacity-60">
            {isLoading ? 'Signing in...' : 'Sign In'}
          </button>
          <div className="text-center mt-3">
            <button type="button" onClick={() => navigate('/forgot-password')} className="text-sm font-bold text-[#092B9C] dark:text-blue-400 hover:underline">Forgot password?</button>
          </div>
        </form>
        <div className="text-center mt-6 text-sm text-slate-500 dark:text-slate-400">
          Need an account? <Link to="/signup" className="text-[#092B9C] dark:text-blue-400 font-bold hover:underline">Register here</Link>
        </div>
      </Card>
    </div>
  );
};

export default LoginPage;
