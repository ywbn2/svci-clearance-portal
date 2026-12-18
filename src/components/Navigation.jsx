import React, { useState, useContext } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, Link, Outlet } from 'react-router-dom';
import { DashboardIcon, StudentsIcon, PenIcon, ShieldIcon, BookIcon, BuildingIcon, FileCheckIcon, FileTextIcon, SunIcon, MoonIcon, CheckCircleIcon, XCircleIcon, CalendarIcon, UserIcon, LockIcon, UsersIcon } from '../icons';
import { AppContext } from '../context/AppContext';
import logoImg from '../assets/logo.png';
import { PageSkeleton } from './Skeleton';


export const Card = React.memo(({ children, className = "" }) => (
  <div className={`bg-white dark:bg-slate-900 p-6 md:p-8 rounded-3xl shadow-sm dark:shadow-md border border-slate-100 dark:border-slate-800/50 ${className}`}>
    {children}
  </div>
));
Card.displayName = 'Card';

export {
  ModalPortal,
  Modal,
  FormModal,
  SecretKeyModal,
  ModalFooter,
  ModalTarget,
  modalLabelClass,
  modalInputClass,
} from './PortalModal';

// --- PAGE COMPONENTS ---

export const Sidebar = ({ isOpen, onClose }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { darkMode, setDarkMode, currentUser, setCurrentUser, setUserPassword } = useContext(AppContext);

  const handleLogout = () => {
    setUserPassword('');
    sessionStorage.removeItem('portal_temp_pass');
    setCurrentUser(null);
    localStorage.removeItem('portal_session');
    navigate('/login');
  };

  const navLinks = currentUser?.roleType === 'Student' ? [
    { path: '/', icon: <DashboardIcon />, label: 'Dashboard' },
    { path: '/profile', icon: <UserIcon />, label: 'Profile' },
  ] : currentUser?.roleType === 'Signatory' ? [
    { path: '/', icon: <DashboardIcon />, label: 'Dashboard' },
    { path: '/students', icon: <StudentsIcon />, label: 'Students' },
    { path: '/requirements', icon: <FileCheckIcon />, label: 'Requirements' },
    { path: '/logs', icon: <FileTextIcon />, label: 'Audit Logs' },
    { path: '/profile', icon: <UserIcon />, label: 'Profile' },
  ] : currentUser?.roleType === 'Validator' ? [
    { path: '/', icon: <DashboardIcon />, label: 'Dashboard' },
    { path: '/students', icon: <StudentsIcon />, label: 'Validate Students' },
    { path: '/logs', icon: <FileTextIcon />, label: 'Audit Logs' },
    { path: '/profile', icon: <UserIcon />, label: 'Profile' },
  ] : [
    { path: '/', icon: <DashboardIcon />, label: 'Dashboard' },
    { path: '/students', icon: <StudentsIcon />, label: 'Students' },
    { path: '/eligible-students', icon: <UsersIcon />, label: 'Student Registry' },
    { path: '/signatories', icon: <PenIcon />, label: 'Signatories' },
    { path: '/validators', icon: <CheckCircleIcon />, label: 'Validators' },
    ...(currentUser?.role === 'Super Admin' ? [{ path: '/dependencies', icon: <LockIcon />, label: 'Clearance Dependencies' }] : []),
    { path: '/requirements', icon: <FileCheckIcon />, label: 'Requirements' },
    { path: '/admin', icon: <ShieldIcon />, label: 'Admin Users' },
    { path: '/courses', icon: <BookIcon />, label: 'Courses' },
    { path: '/departments', icon: <BuildingIcon />, label: 'Departments' },
    { path: '/year-levels', icon: <CalendarIcon />, label: 'Year Levels' },
    { path: '/logs', icon: <FileTextIcon />, label: 'Audit Logs' },
    { path: '/profile', icon: <UserIcon />, label: 'Profile' },
  ];

  const sidebarContent = (
    <div className="sidebar-container w-64 bg-[#092B9C] dark:bg-slate-950 border-r dark:border-slate-800 text-white flex flex-col h-full transition-colors duration-300">
      <div className="p-6 text-center border-b border-white/10 dark:border-slate-800 flex flex-col items-center relative gap-2 shrink-0">
        <button onClick={onClose} className="md:hidden text-white/70 hover:text-white p-1 absolute top-3 right-3">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
        <Link
          to="/"
          onClick={onClose}
          className="rounded-xl transition hover:opacity-90 hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          aria-label="Go to home"
        >
          <img src={logoImg} alt="College Logo" className="w-16 h-16 object-contain drop-shadow-lg" />
        </Link>
        <div>
          <h1 className="text-xl font-black tracking-wider text-white">Clearance Portal</h1>
          <p className="text-[9px] font-bold text-blue-200 mt-0.5 opacity-90 uppercase tracking-widest leading-relaxed">Saint Vincent's College Incorporated</p>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-1 overflow-y-auto sidebar-scroll">
        {navLinks.map((link) => (
          <Link key={link.path} to={link.path} onClick={onClose} className={`w-full text-left p-3 rounded-lg font-bold transition flex items-center gap-3 ${location.pathname === link.path ? 'bg-white text-[#092B9C] dark:bg-blue-600 dark:text-white shadow-md' : 'hover:bg-white/10 text-white/90'}`}>
            <span>{link.icon}</span> {link.label}
          </Link>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10 dark:border-slate-800 space-y-3 bg-[#07227d] dark:bg-slate-900/50 shrink-0">
        <button
          type="button"
          role="switch"
          aria-checked={darkMode}
          aria-label="Toggle dark mode"
          onClick={() => setDarkMode(!darkMode)}
          className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-black/20 dark:bg-white/10 hover:bg-black/30 dark:hover:bg-white/15 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50 cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0 pointer-events-none">
            {darkMode ? (
              <MoonIcon className="w-4 h-4 text-blue-200 shrink-0" />
            ) : (
              <SunIcon className="w-4 h-4 text-amber-200 shrink-0" />
            )}
            <span className="text-sm font-bold text-white/90 truncate">
              {darkMode ? 'Dark mode' : 'Light mode'}
            </span>
          </div>
          <div
            className={`relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200 pointer-events-none ${
              darkMode ? 'bg-blue-400' : 'bg-white/25'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-transform duration-200 ${
                darkMode ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </div>
        </button>
        <div className="text-sm text-blue-200 text-center">
          {currentUser?.roleType === 'Student'
            ? 'Student Portal'
            : currentUser?.roleType === 'Signatory'
              ? <span className="leading-tight">
                <span className="font-black text-white">{currentUser?.role || 'Signatory'}</span>
                {currentUser?.office && currentUser?.office !== currentUser?.role && (
                  <span className="block text-blue-300 text-xs">{currentUser.office}{currentUser.dept_code ? ` — ${currentUser.dept_code}` : ''}</span>
                )}
                {currentUser?.dept_code && currentUser?.office === currentUser?.role && (
                  <span className="block text-blue-300 text-xs">{currentUser.dept_code} Dept.</span>
                )}
              </span>
              : currentUser?.roleType === 'Validator'
                ? <span className="leading-tight">
                  <span className="font-black text-white">Validator</span>
                  {currentUser?.office && (
                    <span className="block text-blue-300 text-xs">{currentUser.office}{currentUser.dept_code ? ` — ${currentUser.dept_code}` : ''}</span>
                  )}
                </span>
                : 'Admin Portal'}
          <br />
          <span className="text-white font-bold tracking-wide text-xs break-all">{currentUser?.name || currentUser?.email || 'User'}</span>
        </div>
        <button onClick={handleLogout} className="w-full py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/40 border border-rose-400/30 text-rose-200 hover:text-white font-bold text-sm transition flex items-center justify-center gap-2 mt-2">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h6a2 2 0 012 2v1" /></svg>
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop: always visible sticky sidebar */}
      <div className="hidden md:flex h-screen sticky top-0 flex-shrink-0">
        {sidebarContent}
      </div>

      {/* Mobile: slide-in drawer with backdrop */}
      {isOpen && (
        <div className="fixed inset-0 z-[9998] md:hidden flex">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/50" onClick={onClose} />
          {/* Drawer */}
          <div className="relative z-10 h-full flex-shrink-0 flex">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

export const Topbar = ({ onMenuToggle }) => {
  const location = useLocation();
  const { currentUser } = useContext(AppContext);
  const getTitle = () => {
    switch (location.pathname) {
      case '/': return 'Dashboard';
      case '/students': return 'Student Management';
      case '/signatories': return 'Signatories & Offices';
      case '/admin': return 'Admin Users';
      case '/validators': return 'Validators';
      case '/courses': return 'Courses Configuration';
      case '/departments': return 'Department Configuration';
      case '/year-levels': return 'Year Levels';
      case '/requirements': return 'Requirements';
      case '/logs': return 'Audit Logs';
      case '/profile': return 'My Profile';
      case '/eligible-students': return 'Student Registry';
      case '/dependencies': return 'Clearance Dependencies';
      default: return 'Clearance Portal';
    }
  };

  return (
    <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-4 flex justify-between items-center sticky top-0 z-10 transition-colors">
      <div className="flex items-center gap-3">
        {/* Hamburger — only on mobile */}
        <button onClick={onMenuToggle} className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <h1 className="text-lg sm:text-xl font-black text-slate-800 dark:text-white">{getTitle()}</h1>
      </div>
      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-3">
          <span className="font-bold text-slate-700 dark:text-slate-300 truncate max-w-[120px] sm:max-w-[200px]" title={currentUser?.name}>{currentUser?.name}</span>
          {currentUser?.roleType && (
            <span className={`text-[10px] uppercase font-black tracking-wider px-2 py-1 rounded-md shadow-sm ${currentUser.roleType === 'Admin' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50' :
                currentUser.roleType === 'Signatory' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400 border border-purple-200 dark:border-purple-800/50' :
                  currentUser.roleType === 'Validator' ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800/50' :
                    'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50'
              }`}>
              {currentUser.roleType}
            </span>
          )}
        </div>
      </div>
    </header>
  );
};

export const ProtectedAdminLayout = ({ children }) => {
  const { currentUser, darkMode, isInitialized } = useContext(AppContext);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  if (!currentUser) return <Navigate to="/login" replace />;
  return (
    <div className={`flex bg-slate-50/50 dark:bg-[#0a0f1c] h-screen text-slate-800 dark:text-slate-100 font-sans transition-colors duration-300 ${darkMode ? 'dark' : ''}`}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        <Topbar onMenuToggle={() => setSidebarOpen(o => !o)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          {!isInitialized ? <PageSkeleton /> : children}
        </main>
      </div>
    </div>
  );
};

export const StudentPortalLayout = () => {
  const { darkMode, isInitialized } = useContext(AppContext);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  return (
    <div className={`flex bg-slate-50/50 dark:bg-[#0a0f1c] h-screen text-slate-800 dark:text-slate-100 font-sans transition-colors duration-300 ${darkMode ? 'dark' : ''} print:bg-white print:text-black print:h-auto print:overflow-visible`}>
      <div className="print:hidden">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      </div>
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0 print:h-auto print:overflow-visible">
        <div className="print:hidden">
          <Topbar onMenuToggle={() => setSidebarOpen(o => !o)} />
        </div>
        <main className="flex-1 overflow-y-auto p-4 md:p-8 print:p-0 print:overflow-visible">
          {!isInitialized ? <PageSkeleton /> : <Outlet />}
        </main>
      </div>
    </div>
  );
};

export const GenericPlaceholder = ({ title, desc }) => (
  <Card className="flex flex-col items-center justify-center h-96 border-dashed">
    <h2 className="text-2xl font-black text-slate-400 dark:text-slate-500 mb-2">{title}</h2>
    <p className="text-slate-500 dark:text-slate-400">{desc}</p>
    <button className="mt-6 px-4 py-2 bg-[#092B9C] text-white rounded-lg font-bold">+ Add New Entry</button>
  </Card>
);

// --- LAYOUT COMPONENTS ---

