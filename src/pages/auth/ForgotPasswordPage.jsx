import React, { useState, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import logoImg from '../../assets/logo.png';
import { AuthPageSkeleton } from '../../components/Skeleton';
import emailjs from '@emailjs/browser';

const ForgotPasswordPage = () => {
  const { darkMode, students, adminUsers, signatories, validators, currentUser, showToast, isInitialized } = useContext(AppContext);
  const navigate = useNavigate();
  
  useEffect(() => {
    if (currentUser) {
      navigate('/', { replace: true });
    }
  }, [currentUser, navigate]);
  
  const [step, setStep] = useState(0); 
  const [email, setEmail] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [userCode, setUserCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [matchedUserParams, setMatchedUserParams] = useState(null);

  const handleSendCode = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;
    setIsLoading(true);
    setError('');

    let matchedUser = null;

    // Query minimal safe columns only (never select password/secret_key)
    let { data: sMatch } = await supabase.from('students').select('id, name, firstname').ilike('email', cleanEmail).maybeSingle();
    if (sMatch) { matchedUser = sMatch; }
    else {
      let { data: aMatch } = await supabase.from('admin_users').select('id, name').ilike('email', cleanEmail).maybeSingle();
      if (aMatch) { matchedUser = aMatch; }
      else {
        let { data: sigMatch } = await supabase.from('signatories').select('id, name').ilike('email', cleanEmail).maybeSingle();
        if (sigMatch) { matchedUser = sigMatch; }
        else {
          let { data: valMatch } = await supabase.from('validators').select('id, name').ilike('email', cleanEmail).maybeSingle();
          if (valMatch) { matchedUser = valMatch; }
        }
      }
    }

    if (!matchedUser) {
      setIsLoading(false);
      return setError("Email not registered in the system.");
    }

    const { data: otpRes, error: otpErr } = await supabase.rpc('create_verification_otp', {
      p_email: cleanEmail,
      p_purpose: 'reset_password',
    });

    if (otpErr || !otpRes?.success) {
      setIsLoading(false);
      return setError(otpErr?.message || otpRes?.message || "Failed to generate reset code.");
    }

    const code = otpRes.code;

    try {
      const templateParams = {
        to_email: cleanEmail,
        to_name: matchedUser.name || matchedUser.firstname || "User",
        message: `Your password reset code is: ${code} (expires in 10 minutes)`
      };
      await emailjs.send(
        import.meta.env.VITE_EMAILJS_SERVICE_ID || 'service_0r4tx49',
        import.meta.env.VITE_EMAILJS_TEMPLATE_ID || 'template_gk42m8r',
        templateParams,
        import.meta.env.VITE_EMAILJS_PUBLIC_KEY || 'hZ46URb2jaXrMXLME'
      );
      setStep(1);
    } catch (err) {
      console.error("EmailJS Error:", err);
      setError("Failed to send email: " + (err.text || err.message || "Unknown error. Check EmailJS settings."));
    }
    setIsLoading(false);
  };

  const handleVerifyCode = (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(userCode.trim())) return setError("Please enter the 6-digit verification code.");
    setError('');
    setStep(2);
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) return setError("Password must be at least 8 characters.");
    setIsLoading(true);
    setError('');

    const { data, error: rpcErr } = await supabase.rpc('verify_and_consume_otp', {
      p_email: email.trim().toLowerCase(),
      p_purpose: 'reset_password',
      p_code: userCode.trim(),
      p_student_id: null,
      p_new_password: newPassword,
    });

    setIsLoading(false);
    if (rpcErr) {
      setError("Failed to reset password: " + rpcErr.message);
    } else if (!data?.success) {
      setStep(1);
      setError(data?.message || "Invalid or expired verification code.");
    } else {
      showToast("Password successfully reset!");
      navigate('/login');
    }
  };

  if (!isInitialized) return <AuthPageSkeleton />;

  return (
    <div className={`min-h-screen flex items-center justify-center bg-svci-canvas dark:bg-svci-canvas-dark p-4 transition-colors ${darkMode ? 'dark' : ''}`}>
      <Card className="w-full max-w-md relative">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="p-1.5 rounded-full bg-svci-navy/10 dark:bg-white/5 ring-1 ring-svci-gold/50 mb-3">
            <img src={logoImg} alt="SVCI Crest" className="w-12 h-12 object-contain" />
          </div>
          <h2 className="font-academic text-2xl font-bold text-slate-900 dark:text-white">Recover Password</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {step === 0 ? "Enter your registered email address" : step === 1 ? "Enter the 6-digit verification code" : "Create a new password"}
          </p>
        </div>
        
        {error && <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 px-4 py-3 rounded-xl text-sm font-medium mb-4">{error}</div>}

        {step === 0 && (
          <form onSubmit={handleSendCode} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Email Address</label>
              <input type="email" value={email} onChange={e=>setEmail(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="you@example.com" required />
            </div>
            <button type="submit" disabled={isLoading} className="w-full py-3 bg-svci-navy hover:bg-svci-navy-hover text-white text-sm font-semibold rounded-xl shadow-sm transition-colors mt-2 disabled:opacity-50 cursor-pointer">
              {isLoading ? 'Sending…' : 'Send Reset Code'}
            </button>
            <div className="text-center mt-3">
              <button type="button" onClick={() => navigate('/login')} className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:underline cursor-pointer">Back to Login</button>
            </div>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <input type="text" value={userCode} onChange={e=>setUserCode(e.target.value)} className="w-full p-4 text-center text-2xl tracking-widest tabular-nums border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="000000" maxLength={6} required />
            <button type="submit" className="w-full py-3 bg-svci-navy hover:bg-svci-navy-hover text-white text-sm font-semibold rounded-xl shadow-sm transition-colors disabled:opacity-50 cursor-pointer">
              Verify Code
            </button>
            <button type="button" onClick={() => setStep(0)} className="w-full py-2 mt-1 text-slate-500 dark:text-slate-400 hover:underline text-xs font-semibold cursor-pointer">Cancel</button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">New Password</label>
              <input type="password" name="new-password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/15 outline-none transition-colors" placeholder="At least 8 characters" required />
            </div>
            <button type="submit" disabled={isLoading} className="w-full py-3 bg-svci-navy hover:bg-svci-navy-hover text-white text-sm font-semibold rounded-xl shadow-sm transition-colors disabled:opacity-50 cursor-pointer">
              {isLoading ? 'Saving…' : 'Update Password'}
            </button>
          </form>
        )}
      </Card>
    </div>
  );
};

export default ForgotPasswordPage;
