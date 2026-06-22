import React, { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../context/AppContext';
import { Card } from '../components/Navigation';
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
      role: "Programmer, System Analyst",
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
      role: "Project Manager, and Tester",
      photo: jaevenPhoto,
      description: "Project manager and quality assurance lead. Structured task milestones, tracked deliverables, and conducted comprehensive automated and manual testing."
    },
    {
      name: "Ervin Jay M. Balansag",
      role: "Adviser",
      photo: kennethPhoto,
      description: "Project mentor and adviser. Provided academic direction, technical oversight, and architectural guidance to align the system with institutional clearance standards."
    }
  ];

  return (
    <div className={`min-h-screen lg:h-screen lg:overflow-hidden bg-slate-50/50 dark:bg-[#0a0f1c] transition-colors duration-300 py-6 px-4 sm:px-6 lg:px-8 flex flex-col justify-between relative overflow-hidden ${darkMode ? 'dark' : ''}`}>
      
      {/* Background Watermark Logo */}
      <div className="absolute inset-0 z-0 flex items-center justify-center pointer-events-none overflow-hidden">
        <img 
          src={logoImg} 
          alt="Watermark Logo" 
          className="w-[500px] h-[500px] md:w-[650px] md:h-[650px] lg:w-[800px] lg:h-[800px] object-contain opacity-[0.09] dark:opacity-[0.06] select-none pointer-events-none"
        />
      </div>

      {/* Theme Toggle Button */}
      <button 
        type="button"
        onClick={() => setDarkMode(!darkMode)}
        className="fixed top-6 right-6 p-3 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-355 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-md hover:shadow-lg hover:scale-105 transition-all duration-300 cursor-pointer z-50"
        aria-label="Toggle dark mode"
      >
        {darkMode ? <SunIcon className="w-5 h-5 text-amber-400" /> : <MoonIcon className="w-5 h-5 text-slate-700" />}
      </button>

      <div className="max-w-7xl w-full mx-auto flex-1 flex flex-col justify-between gap-4 lg:gap-6 animate-fade-in relative z-10">
        
        {/* Header/About the system Section - Glassmorphism */}
        <div className="relative overflow-hidden border border-slate-200/50 dark:border-slate-800/50 shadow-[0_20px_50px_rgba(9,43,156,0.03)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)] p-6 md:p-8 rounded-3xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-md">
          <div className="absolute top-0 right-0 -mt-10 -mr-10 w-40 h-40 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>
          
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-4xl">
              <span className="inline-block text-[11px] font-black tracking-widest text-[#092B9C] dark:text-blue-400 uppercase bg-blue-50 dark:bg-blue-900/30 px-3 py-1 rounded-full">
                Software Engineering Project
              </span>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-800 dark:text-white tracking-tight leading-tight">
                About the <span className="text-[#092B9C] dark:text-blue-500">Modern Clearance System</span>
              </h1>
              <p className="text-slate-600 dark:text-slate-350 font-semibold text-xs sm:text-sm lg:text-base leading-relaxed">
                The Modern Clearance System is a web-based platform designed to streamline and automate the clearance process for students and offices. It provides efficient tracking, approval management, and record keeping, reducing paperwork and improving transparency, accuracy, and convenience for all users.
              </p>
            </div>
            
            <div className="shrink-0 flex items-center">
              <button 
                onClick={() => navigate('/login')} 
                className="w-full sm:w-auto px-6 py-3 bg-[#092B9C] hover:bg-blue-800 text-white font-extrabold text-base rounded-xl shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-2 cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                Back to Login
              </button>
            </div>
          </div>
        </div>

        {/* Team Members Grid Section */}
        <div className="space-y-3 lg:space-y-4 flex-1 flex flex-col justify-center">
          <div className="text-center md:text-left">
            <h2 className="text-xl lg:text-2xl font-black text-slate-800 dark:text-white tracking-tight">
              Meet the Development Team
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs font-semibold">
              The creative minds behind Saint Vincent's College Incorporated's clearance portal
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {teamMembers.map((member, index) => (
              <div 
                key={index} 
                className="group relative flex flex-col h-full bg-white/70 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-800/50 rounded-2xl shadow-sm hover:shadow-xl dark:shadow-md/50 transition-all duration-300 hover:-translate-y-1.5 overflow-hidden"
              >
                {/* Accent Top Border/Background decoration */}
                <div className="h-1 bg-gradient-to-r from-[#092B9C] to-blue-500 w-full"></div>
                
                {/* Details Container */}
                <div className="p-4 lg:p-6 flex flex-col items-center text-center space-y-3 lg:space-y-4 flex-grow">
                  {/* Photo container (Circular) */}
                  <div className="relative w-28 h-28 lg:w-32 lg:h-32 overflow-hidden bg-slate-100 dark:bg-slate-800 rounded-full border-4 border-slate-100 dark:border-slate-800 shadow-sm shrink-0">
                    <img 
                      src={member.photo} 
                      alt={member.name} 
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                      loading="lazy"
                    />
                  </div>

                  <div className="space-y-1.5 w-full">
                    <h3 className="text-base lg:text-lg font-black text-slate-800 dark:text-white tracking-tight leading-snug">
                      {member.name}
                    </h3>
                    <p className="text-xs uppercase font-extrabold tracking-widest text-[#092B9C] dark:text-blue-400">
                      {member.role}
                    </p>
                  </div>
                  
                  <p className="text-slate-600 dark:text-slate-350 text-xs font-semibold leading-relaxed line-clamp-4 lg:line-clamp-5 px-1 flex-grow">
                    {member.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer info */}
        <div className="text-center text-xs font-semibold text-slate-400 dark:text-slate-500">
          Saint Vincent's College Incorporated © {new Date().getFullYear()} — Clearance Portal Software Engineering Project
        </div>
        
      </div>
    </div>
  );
};

export default AboutUsPage;
