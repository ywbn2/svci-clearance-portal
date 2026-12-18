import React, { useState, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppContext } from '../../context/AppContext';
import { EyeIcon, EyeOffIcon, SunIcon, MoonIcon, CheckCircleIcon, ShieldIcon, FileTextIcon } from '../../icons';
import logoImg from '../../assets/logo.png';
import { Card } from '../../components/Navigation';
import { AuthPageSkeleton } from '../../components/Skeleton';
import { supabase } from '../../supabaseClient';

const LoginPage = () => {
  const { adminUsers, signatories, validators, students, setCurrentUser, currentUser, darkMode, setDarkMode, isInitialized } = useContext(AppContext);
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
    const trimmedInput = email.trim();
    if (!trimmedInput || !password) return setError("Please fill all fields");
    setIsLoading(true);
    setError('');

    const { data, error: rpcError } = await supabase.rpc('authenticate_portal_user', {
      p_identifier: trimmedInput,
      p_password: password,
    });

    if (rpcError) {
      setIsLoading(false);
      return setError("Authentication service error: " + rpcError.message);
    }

    if (data?.success && data.user && data.roleType) {
      setIsLoading(false);
      const userSession = { ...data.user, roleType: data.roleType };
      localStorage.setItem('portal_session', JSON.stringify(userSession));
      sessionStorage.setItem('portal_temp_pass', password);
      setCurrentUser(userSession);
      // Force page reload so AppContext fetches the privileged data arrays
      window.location.href = '/';
      return;
    }

    setIsLoading(false);
    setError(data?.message || "Invalid ID or password. Please check your credentials and try again.");
  };

  if (!isInitialized) return <AuthPageSkeleton />;

  return (
    <div className={`min-h-screen flex bg-svci-canvas dark:bg-svci-canvas-dark transition-colors relative ${darkMode ? 'dark' : ''}`}>
      {/* Theme Toggle Button */}
      <button
        type="button"
        onClick={() => setDarkMode(!darkMode)}
        className="fixed top-5 right-5 p-2.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition-colors cursor-pointer z-50"
        aria-label="Toggle dark mode"
      >
        {darkMode ? <SunIcon className="w-5 h-5 text-svci-gold-light" /> : <MoonIcon className="w-5 h-5 text-slate-700" />}
      </button>

      {/* Left Institutional Panel (Desktop) */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-svci-navy dark:bg-svci-navy-dark text-white relative overflow-hidden flex-col justify-between p-12 border-r border-svci-navy-deep dark:border-slate-800">
        {/* Subtle Gold top trim */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-svci-gold" />
        {/* Faint Crest Watermark */}
        <img
          src={logoImg}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute -bottom-20 -right-20 w-[26rem] h-[26rem] object-contain opacity-[0.06]"
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="p-1.5 rounded-full bg-white/10 ring-1 ring-svci-gold/50">
            <img src={logoImg} alt="SVCI Crest" className="w-11 h-11 object-contain" />
          </div>
          <div>
            <p className="text-xs font-semibold text-svci-gold-light tracking-wide">Saint Vincent&apos;s College Incorporated</p>
            <p className="text-xs text-blue-200/80">Dipolog City · Official Academic Portal</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6 my-auto py-10">
          <div className="space-y-3">
            <div className="w-12 h-0.5 bg-svci-gold" />
            <h1 className="font-academic text-4xl xl:text-[2.75rem] font-bold leading-[1.15] tracking-tight text-white">
              Online Clearance Portal
            </h1>
            <p className="text-sm xl:text-base text-blue-100/85 leading-relaxed">
              Track semester clearance obligations, coordinate office sign-offs, and download verified clearance records in one place.
            </p>
          </div>

          <ul className="space-y-3.5 pt-2 text-sm text-blue-100/90">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 p-1.5 rounded-lg bg-white/10 text-svci-gold-light shrink-0">
                <CheckCircleIcon className="w-4 h-4" />
              </span>
              <span>View real-time clearance status across school, SSG, and department offices.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 p-1.5 rounded-lg bg-white/10 text-svci-gold-light shrink-0">
                <ShieldIcon className="w-4 h-4" />
              </span>
              <span>Dedicated workspaces for students, requirement validators, signatories, and administrators.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 p-1.5 rounded-lg bg-white/10 text-svci-gold-light shrink-0">
                <FileTextIcon className="w-4 h-4" />
              </span>
              <span>Export printable clearance forms once all required offices have signed off.</span>
            </li>
          </ul>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-blue-200/75 border-t border-white/10 pt-5">
          <span>© 2026 Saint Vincent&apos;s College Incorporated</span>
          <button
            type="button"
            onClick={() => navigate('/about')}
            className="text-svci-gold-light hover:text-white font-semibold transition-colors cursor-pointer"
          >
            About the Team
          </button>
        </div>
      </aside>

      {/* Right Login Workspace */}
      <main className="flex-1 flex flex-col items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-md space-y-6">
          {/* Compact Crest Header (Mobile / Tablet) */}
          <div className="lg:hidden flex flex-col items-center text-center gap-2.5">
            <div className="p-2 rounded-full bg-svci-navy/10 dark:bg-white/5 ring-1 ring-svci-gold/50">
              <img src={logoImg} alt="SVCI Crest" className="w-14 h-14 object-contain" />
            </div>
            <div>
              <p className="text-xs font-semibold text-svci-navy dark:text-svci-gold-light">Saint Vincent&apos;s College Incorporated</p>
              <h1 className="font-academic text-2xl font-bold text-slate-900 dark:text-white mt-0.5">Clearance Portal</h1>
            </div>
          </div>

          <Card className="w-full">
            <div className="mb-6">
              <h2 className="font-academic text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Sign in to your account</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Enter your School ID or institutional email to continue.
              </p>
            </div>

            {error && (
              <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 px-4 py-3 rounded-xl text-sm font-medium mb-5">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  School ID or Email
                </label>
                <input
                  id="login-email"
                  type="text"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full px-3.5 py-3 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors"
                  placeholder="e.g. 2024-00123 or name@svci.edu.ph"
                  autoComplete="username"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => navigate('/forgot-password')}
                    className="text-xs font-semibold text-svci-navy dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full px-3.5 py-3 pr-11 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors"
                    placeholder="Enter your password"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onMouseDown={() => setShowPassword(true)}
                    onMouseUp={() => setShowPassword(false)}
                    onMouseLeave={() => setShowPassword(false)}
                    onTouchStart={(e) => { e.preventDefault(); setShowPassword(true); }}
                    onTouchEnd={() => setShowPassword(false)}
                    onContextMenu={(e) => e.preventDefault()}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-svci-navy dark:hover:text-blue-400 select-none cursor-pointer transition-colors"
                  >
                    {showPassword ? <EyeOffIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 bg-svci-navy hover:bg-svci-navy-hover text-white text-sm font-semibold rounded-xl shadow-sm transition-colors mt-2 disabled:opacity-60 cursor-pointer"
              >
                {isLoading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800 text-center text-sm text-slate-600 dark:text-slate-400">
              New student?{' '}
              <Link to="/signup" className="text-svci-navy dark:text-blue-400 font-semibold hover:underline">
                Register your account
              </Link>
            </div>
          </Card>

          {/* Mobile Footer & About Us */}
          <div className="lg:hidden flex flex-col items-center gap-3 text-center">
            <button
              type="button"
              onClick={() => navigate('/about')}
              className="px-4 py-1.5 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-svci-navy dark:text-blue-400 font-semibold rounded-xl border border-slate-200 dark:border-slate-800 text-xs transition-colors cursor-pointer"
            >
              About the Team
            </button>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saint Vincent&apos;s College Incorporated © 2026
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default LoginPage;
