import React, { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../context/AppContext';
import { SunIcon, MoonIcon } from '../icons';
import logoImg from '../assets/logo.png';
import jaevenPhoto from '../assets/jaeven_humphrey_t_diva.jpg';
import kennethPhoto from '../assets/kenneth_r_mosqueda.jpg';
import jaysonPhoto from '../assets/jayson_y_clabria.jpg';
import ervinPhoto from '../assets/ervin_jay_m_balansag.jpg';

const AboutUsPage = () => {
  const { darkMode, setDarkMode } = useContext(AppContext);
  const navigate = useNavigate();

  const teamMembers = [
    {
      name: "Jaeven Humphrey T. Diva",
      role: "Programmer & System Analyst",
      photo: ervinPhoto,
      description: "Lead programmer and systems analyst. Architected the database schema, integrated secure authentication systems, and developed the core workflow logic and UI components."
    },
    {
      name: "Kenneth R. Mosqueda",
      role: "Archivist",
      photo: jaysonPhoto,
      description: "Data archivist and documentation specialist. Maintained project requirements history, structured system specifications, and managed informational assets."
    },
    {
      name: "Jayson Y. Clabria",
      role: "Project Manager & Tester",
      photo: jaevenPhoto,
      description: "Project manager and quality assurance lead. Structured task milestones, tracked deliverables, and conducted comprehensive automated and manual testing."
    },
    {
      name: "Ervin Jay M. Balansag",
      role: "Project Adviser",
      photo: kennethPhoto,
      isAdviser: true,
      description: "Project mentor and adviser. Provided academic direction, technical oversight, and architectural guidance to align the system with institutional clearance standards."
    }
  ];

  return (
    <div className={`min-h-screen lg:h-screen lg:overflow-hidden bg-svci-canvas dark:bg-svci-canvas-dark text-slate-900 dark:text-white transition-colors flex flex-col ${darkMode ? 'dark' : ''}`}>
      {/* Slim Institutional Top Bar */}
      <header className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img src={logoImg} alt="SVCI Crest" className="w-8 h-8 object-contain shrink-0" />
            <div className="min-w-0 flex items-baseline gap-2.5">
              <p className="font-academic font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                Saint Vincent&rsquo;s College Incorporated
              </p>
              <span className="hidden md:inline text-xs text-slate-400 dark:text-slate-500">&middot;</span>
              <p className="hidden md:inline text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                Modern Clearance System &mdash; Software Engineering Project
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-svci-navy dark:focus-visible:ring-blue-400 active:scale-[0.98] transition-colors cursor-pointer"
              aria-label="Toggle dark mode"
            >
              {darkMode ? <SunIcon className="w-4 h-4 text-svci-gold-light" /> : <MoonIcon className="w-4 h-4 text-slate-700" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="px-4 py-2 bg-svci-navy hover:bg-svci-navy-hover text-white font-semibold text-sm rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-svci-navy focus-visible:ring-offset-2 dark:focus-visible:ring-blue-400 active:scale-[0.98] transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              Back to Login
            </button>
          </div>
        </div>
      </header>

      {/* Main Single-Viewport Showcase */}
      <main className="flex-1 min-h-0 max-w-7xl w-full mx-auto px-5 sm:px-8 py-4 lg:py-5 flex flex-col gap-4 lg:gap-5 motion-safe:animate-fade-in">
        {/* Compact Title & System Summary */}
        <section className="shrink-0 flex flex-col lg:flex-row lg:items-end justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-0.5 bg-svci-gold" />
              <span className="text-xs font-semibold text-svci-navy dark:text-blue-400">
                About the Development Team
              </span>
            </div>
            <h1 className="font-academic text-2xl sm:text-3xl xl:text-4xl font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
              Modern Clearance System
            </h1>
          </div>
          <p className="text-sm xl:text-base text-slate-600 dark:text-slate-300 max-w-xl leading-snug lg:text-right">
            A web-based clearance portal built for SVCI to automate student clearance tracking, office approvals, and verified records.
          </p>
        </section>

        {/* Full-Height 2x2 Big Team Grid */}
        <section className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 lg:grid-rows-2 gap-4 lg:gap-5">
          {teamMembers.map((member) => (
            <article
              key={member.name}
              className={`bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 ${
                member.isAdviser ? 'border-t-svci-gold' : 'border-t-svci-navy'
              } rounded-2xl p-6 xl:p-8 shadow-card flex flex-col sm:flex-row items-center gap-6 xl:gap-7 h-full min-h-0 transition-colors hover:border-slate-300 dark:hover:border-slate-700`}
            >
              <div className="w-28 h-28 sm:w-32 sm:h-32 xl:w-40 xl:h-40 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 ring-2 ring-slate-200/80 dark:ring-slate-700 shrink-0">
                <img
                  src={member.photo}
                  alt={member.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0">
                <div>
                  <h2 className="font-academic text-xl sm:text-2xl xl:text-[1.75rem] font-bold text-slate-900 dark:text-white leading-tight">
                    {member.name}
                  </h2>
                  <p className={`text-sm xl:text-base font-semibold mt-1 ${
                    member.isAdviser
                      ? 'text-amber-700 dark:text-svci-gold-light'
                      : 'text-svci-navy dark:text-blue-400'
                  }`}>
                    {member.role}
                  </p>
                </div>

                <p className="text-sm xl:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {member.description}
                </p>
              </div>
            </article>
          ))}
        </section>
      </main>

      <footer className="shrink-0 border-t border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 py-2.5 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto text-center text-xs text-slate-500 dark:text-slate-400">
          Saint Vincent&rsquo;s College Incorporated &copy; {new Date().getFullYear()} &middot; Clearance Portal Software Engineering Project
        </div>
      </footer>
    </div>
  );
};

export default AboutUsPage;
