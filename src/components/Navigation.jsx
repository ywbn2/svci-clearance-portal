import React, { useState, useContext } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, Link, Outlet } from 'react-router-dom';
import { DashboardIcon, StudentsIcon, PenIcon, ShieldIcon, BookIcon, BuildingIcon, FileCheckIcon, FileTextIcon, SunIcon, MoonIcon, CheckCircleIcon, XCircleIcon, CalendarIcon, UserIcon, LockIcon, UsersIcon } from '../icons';
import { AppContext } from '../context/AppContext';
import logoImg from '../assets/logo.png';
import { PageSkeleton } from './Skeleton';


export const Card = React.memo(({ children, className = "" }) => (
  <div className={`bg-white dark:bg-slate-900 p-5 md:p-7 rounded-2xl shadow-card dark:shadow-none border border-slate-200/80 dark:border-slate-800 ${className}`}>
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
    <div className="sidebar-container w-64 bg-svci-navy dark:bg-svci-navy-dark border-r border-svci-navy-deep dark:border-slate-800 text-white flex flex-col h-full transition-colors duration-200">
      {/* Subtle Academic Gold top bar */}
      <div className="h-1 w-full bg-svci-gold shrink-0" />

      <div className="px-5 py-6 text-center border-b border-white/10 dark:border-slate-800/80 flex flex-col items-center relative gap-2.5 shrink-0">
        <button onClick={onClose} aria-label="Close navigation menu" className="md:hidden text-white/75 hover:text-white p-1.5 rounded-lg hover:bg-white/10 absolute top-3 right-3 transition-colors">
          <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
        <Link
          to="/"
          onClick={onClose}
          className="p-1.5 rounded-full bg-white/10 ring-1 ring-svci-gold/50 transition-colors hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-svci-gold"
          aria-label="Go to home"
        >
          <img src={logoImg} alt="SVCI Crest" className="w-14 h-14 object-contain" />
        </Link>
        <div>
          <h1 className="font-academic text-xl font-bold tracking-tight text-white leading-snug">Clearance Portal</h1>
          <p className="text-[11px] font-medium text-svci-gold-light mt-0.5 tracking-wide leading-snug">Saint Vincent&apos;s College Inc.</p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto sidebar-scroll">
        {navLinks.map((link) => {
          const isActive = location.pathname === link.path;
          return (
            <Link
              key={link.path}
              to={link.path}
              onClick={onClose}
              className={`relative w-full text-left px-3.5 py-2.5 rounded-xl text-sm transition-colors flex items-center gap-3 ${
                isActive
                  ? 'bg-white text-svci-navy dark:bg-slate-800 dark:text-white font-semibold shadow-sm'
                  : 'text-blue-100/85 hover:bg-white/10 hover:text-white font-medium'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-svci-gold" aria-hidden="true" />
              )}
              <span className="shrink-0 opacity-90">{link.icon}</span>
              <span className="truncate">{link.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3.5 border-t border-white/10 dark:border-slate-800 space-y-3 bg-svci-navy-deep dark:bg-slate-900/70 shrink-0">
        <button
          type="button"
          role="switch"
          aria-checked={darkMode}
          aria-label="Toggle dark mode"
          onClick={() => setDarkMode(!darkMode)}
          className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-black/20 dark:bg-white/5 hover:bg-black/30 dark:hover:bg-white/10 border border-white/10 transition-colors duration-150 cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0 pointer-events-none">
            {darkMode ? (
              <MoonIcon className="w-4 h-4 text-blue-200 shrink-0" />
            ) : (
              <SunIcon className="w-4 h-4 text-svci-gold-light shrink-0" />
            )}
            <span className="text-xs font-semibold text-white/90 truncate">
              {darkMode ? 'Dark mode' : 'Light mode'}
            </span>
          </div>
          <div
            className={`relative shrink-0 w-10 h-5 rounded-full transition-colors duration-200 pointer-events-none ${
              darkMode ? 'bg-blue-500' : 'bg-white/25'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                darkMode ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </div>
        </button>

        <div className="px-2.5 py-2 rounded-xl bg-white/5 border border-white/10 text-center">
          <div className="text-xs text-svci-gold-light font-semibold">
            {currentUser?.roleType === 'Student'
              ? 'Student Portal'
              : currentUser?.roleType === 'Signatory'
                ? <span className="leading-tight">
                  <span className="text-white">{currentUser?.role || 'Signatory'}</span>
                  {currentUser?.office && currentUser?.office !== currentUser?.role && (
                    <span className="block text-blue-200/85 font-normal mt-0.5">{currentUser.office}{currentUser.dept_code ? ` — ${currentUser.dept_code}` : ''}</span>
                  )}
                  {currentUser?.dept_code && currentUser?.office === currentUser?.role && (
                    <span className="block text-blue-200/85 font-normal mt-0.5">{currentUser.dept_code} Dept.</span>
                  )}
                </span>
                : currentUser?.roleType === 'Validator'
                  ? <span className="leading-tight">
                    <span className="text-white">Validator</span>
                    {currentUser?.office && (
                      <span className="block text-blue-200/85 font-normal mt-0.5">{currentUser.office}{currentUser.dept_code ? ` — ${currentUser.dept_code}` : ''}</span>
                    )}
                  </span>
                  : 'Admin Portal'}
          </div>
          <p className="text-white font-semibold text-xs truncate mt-1" title={currentUser?.name || currentUser?.email || 'User'}>
            {currentUser?.name || currentUser?.email || 'User'}
          </p>
        </div>

        <button onClick={handleLogout} className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-rose-600 border border-white/15 hover:border-rose-500 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer">
          <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h6a2 2 0 012 2v1" /></svg>
          Sign Out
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
    <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-8 py-3.5 flex justify-between items-center sticky top-0 z-10 transition-colors">
      <div className="flex items-center gap-3">
        {/* Hamburger — only on mobile */}
        <button onClick={onMenuToggle} aria-label="Open navigation menu" className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
          <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">{getTitle()}</h1>
      </div>
      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[140px] sm:max-w-[220px]" title={currentUser?.name}>{currentUser?.name}</span>
          {currentUser?.roleType && (
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${currentUser.roleType === 'Admin' ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/50' :
                currentUser.roleType === 'Signatory' ? 'bg-blue-50 text-svci-navy dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/50' :
                  currentUser.roleType === 'Validator' ? 'bg-cyan-50 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300 border border-cyan-200/80 dark:border-cyan-800/50' :
                    'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50'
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
    <div className={`flex bg-svci-canvas dark:bg-svci-canvas-dark h-screen text-slate-800 dark:text-slate-100 font-sans transition-colors duration-200 ${darkMode ? 'dark' : ''}`}>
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
    <div className={`flex bg-svci-canvas dark:bg-svci-canvas-dark h-screen text-slate-800 dark:text-slate-100 font-sans transition-colors duration-200 ${darkMode ? 'dark' : ''} print:bg-white print:text-black print:h-auto print:overflow-visible`}>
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
    <button className="mt-6 px-4 py-2 bg-svci-navy text-white rounded-lg font-semibold">+ Add New Entry</button>
  </Card>
);

// --- LAYOUT COMPONENTS ---

