import React, { useState, useEffect, createContext, useRef, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { supabase } from '../supabaseClient';
import { CheckCircleIcon, XCircleIcon } from '../icons';
import { getAccountStatus, isOfficeClearedForStudent } from '../utils/helpers';

const mapDepartmentsFromDb = (dData = [], dcData = []) =>
  dData.map(d => ({
    id: d.id,
    name: d.name,
    code: d.code,
    assignedCourses: dcData.filter(dc => dc.department_id === d.id).map(dc => dc.course_name),
  }));

const normalizeEligibleRow = (row) => {
  if (!row || typeof row !== 'object') return null;
  const school_id = String(row.school_id ?? row.schoolId ?? '').trim();
  if (!school_id) return null;
  return {
    school_id,
    firstname: String(row.firstname ?? row.first_name ?? row.firstName ?? '').trim(),
    lastname: String(row.lastname ?? row.last_name ?? row.lastName ?? '').trim(),
  };
};

export const normalizeEligibleList = (rows) =>
  (Array.isArray(rows) ? rows : [])
    .map(normalizeEligibleRow)
    .filter(Boolean);

// Context must be exported from its own scope to avoid fast refresh issues
// eslint-disable-next-line react-refresh/only-export-components
export const AppContext = createContext();

// Above ModalPortal (9999) and page modals (up to 99999)
const TOAST_Z_INDEX = 100000;

// ── Internal Modal (kept here to avoid circular import with Navigation.jsx) ──
const ModalPortal = ({ children, isDark = false }) => {
  if (typeof document === 'undefined') return null;
  return ReactDOM.createPortal(
    <div className={isDark ? 'dark' : ''} style={{ position: 'fixed', inset: 0, zIndex: 9999 }}>{children}</div>,
    document.body
  );
};

const ToastPortal = ({ children, isDark = false }) => {
  if (typeof document === 'undefined') return null;
  return ReactDOM.createPortal(
    <div
      className={isDark ? 'dark' : ''}
      style={{ position: 'fixed', inset: 0, zIndex: TOAST_Z_INDEX, pointerEvents: 'none' }}
    >
      {children}
    </div>,
    document.body
  );
};

const Modal = ({ isOpen, title, text, confirmText, onConfirm, onCancel, isDanger, isDark = false }) => {
  if (!isOpen) return null;
  return (
    <ModalPortal isDark={isDark}>
      <div
        className="flex items-center justify-center p-4 animate-fade-in bg-black/30 dark:bg-black/60"
        style={{ position: 'fixed', inset: 0, transition: 'opacity 0.2s ease' }}
      >
        <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-[0_30px_60px_rgba(0,0,0,0.18)] border border-slate-200/50 dark:border-slate-800/50">
          <h2 className={`text-2xl font-black mb-2 ${isDanger ? 'text-rose-600 dark:text-rose-500' : 'text-slate-800 dark:text-white'}`}>{title}</h2>
          <p className="text-slate-600 dark:text-slate-400 mb-6">{text}</p>
          <div className="flex gap-4">
            <button onClick={onCancel} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-white font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors duration-150">Cancel</button>
            <button onClick={onConfirm} className={`flex-1 py-3 text-white font-bold rounded-2xl shadow-md transition ${isDanger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#092B9C] hover:bg-blue-800'}`}>{confirmText}</button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};


// ── Expiration helpers ──────────────────────────────────────────

const DARK_MODE_KEY = 'portal_dark_mode';

const readStoredDarkMode = () => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(DARK_MODE_KEY) === 'true';
};

const applyDarkModeToDocument = (isDark) => {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', isDark);
};

export const AppProvider = ({ children }) => {
  // All state declarations BEFORE any useEffect
  const [darkMode, setDarkMode] = useState(() => {
    const isDark = readStoredDarkMode();
    applyDarkModeToDocument(isDark);
    return isDark;
  });
  const [signingEnabled, setSigningEnabled] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);

  // Refs for debouncing must be at component level, not inside useEffect
  const coursesRefreshTimeout = useRef(null);
  const deptRefreshTimeout = useRef(null);
  const eligibleTableExists = useRef(false); // tracks if eligible_students table is available
  const studentUpdateBatch = useRef(new Map()); // Batch student updates
  const studentUpdateTimeout = useRef(null); // Debounce timer for student updates
  const currentUserRef = useRef(null); // Always-fresh ref to currentUser for closures

  const [courses, setCourses] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [yearLevels, setYearLevels] = useState(['1st Year', '2nd Year', '3rd Year', '4th Year']); // defaults, overwritten by DB
  const [students, setStudents] = useState([]);

  const [offices, setOffices] = useState([]);
  const [officeCategories, setOfficeCategories] = useState({});
  const [officeDependencies, setOfficeDependencies] = useState({}); // { office: [dependencies] }

  const [signatories, setSignatories] = useState([]);
  const [validators, setValidators] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [eligibleStudents, setEligibleStudents] = useState([]); // Master list of pre-approved students

  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('portal_session');
    if (saved) {
      try { 
        const user = JSON.parse(saved); 
        if (user && user.office) {
          const legacyMap = {
            "Dean's Office": "Department Dean",
            "Dept. Treasurer": "Department Treasurer",
            "Dept. Governor": "Department Governor",
            "Dept. Adviser": "Department Adviser"
          };
          if (legacyMap[user.office]) {
            user.office = legacyMap[user.office];
            localStorage.setItem('portal_session', JSON.stringify(user));
          }
        }
        return user;
      } catch { return null; }
    }
    return null;
  });

  const [toast, setToast] = useState(null);
  const [isExiting, setIsExiting] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [userPassword, setUserPassword] = useState(() => {
    if (typeof window === 'undefined') return '';
    const temp = sessionStorage.getItem('portal_temp_pass') || '';
    sessionStorage.removeItem('portal_temp_pass');
    return temp;
  });

  const showConfirm = (message, title = "Confirm Action", isDanger = true) => {
    return new Promise((resolve) => {
      setConfirmDialog({
        message, title, isDanger,
        onConfirm: () => { setConfirmDialog(null); resolve(true); },
        onCancel: () => { setConfirmDialog(null); resolve(false); }
      });
    });
  };

  const toastTimeout = useRef(null);
  const exitTimeout = useRef(null);

  const showToast = (message, type = 'success') => {
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    if (exitTimeout.current) clearTimeout(exitTimeout.current);
    
    setToast({ message, type });
    setIsExiting(false);
    
    toastTimeout.current = setTimeout(() => {
      setIsExiting(true);
      exitTimeout.current = setTimeout(() => {
        setToast(null);
        setIsExiting(false);
      }, 450); 
    }, 3000);
  };

  useEffect(() => {
    localStorage.setItem(DARK_MODE_KEY, String(darkMode));
    applyDarkModeToDocument(darkMode);
  }, [darkMode]);

  // Settings fetch effect
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data, error } = await supabase.from('app_settings').select('signing_enabled, offices, office_categories, year_levels, office_dependencies').eq('id', 1).single();
        if (error) {
          console.error('Error fetching app settings:', error);
          return;
        }
        if (data) {
          setSigningEnabled(data.signing_enabled);
          if (data.offices) setOffices(data.offices);
          if (data.office_categories) setOfficeCategories(data.office_categories);
          if (data.year_levels && data.year_levels.length > 0) setYearLevels(data.year_levels);
          if (data.office_dependencies) setOfficeDependencies(data.office_dependencies);
        }
      } catch (error) {
        console.error('Error in fetchSettings:', error);
      }
    };
    fetchSettings();

  }, []);

  useEffect(() => {
    currentUserRef.current = currentUser;
    if (!currentUser) {
      setUserPassword('');
      sessionStorage.removeItem('portal_temp_pass');
      localStorage.removeItem('portal_session');
    } else {
      localStorage.setItem('portal_session', JSON.stringify(currentUser));
    }
  }, [currentUser]);

  // Sync logged-in student's session when their DB record is updated in real-time
  useEffect(() => {
    let timerId = null;
    if (currentUser?.roleType === 'Student') {
      const updated = students.find(s => s.id === currentUser?.id);
      if (updated) {
        // Auto-logout if account becomes deactivated or expired
        const status = getAccountStatus(updated);
        if (status === 'Deactivated' || status === 'Expired') {
          timerId = setTimeout(() => {
            setUserPassword('');
            sessionStorage.removeItem('portal_temp_pass');
            setCurrentUser(null);
            localStorage.removeItem('portal_session');
            showToast(`Your account has been ${status.toLowerCase()}. You have been safely logged out.`, 'error');
          }, 0);
          return () => { if (timerId) clearTimeout(timerId); };
        }

        if (JSON.stringify(updated.office_clearances) !== JSON.stringify(currentUser?.office_clearances)) {
          timerId = setTimeout(() => {
            setCurrentUser(prev => (prev ? { ...prev, office_clearances: updated.office_clearances } : null));
          }, 0);
        }
      }
    }
    return () => { if (timerId) clearTimeout(timerId); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.roleType, students]);

  // Auto-logout if the currently logged-in user's account is deleted remotely
  useEffect(() => {
    const accountWatcher = supabase.channel('rt-account-deletion-watch')
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'signatories' }, ({ old: row }) => {
        setCurrentUser(prev => {
          if (prev && prev.id === row.id) {
            localStorage.removeItem('portal_session');
            return null;
          }
          return prev;
        });
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'students' }, ({ old: row }) => {
        setCurrentUser(prev => {
          if (prev && prev.id === row.id) {
            localStorage.removeItem('portal_session');
            return null;
          }
          return prev;
        });
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'validators' }, ({ old: row }) => {
        setCurrentUser(prev => {
          if (prev && prev.id === row.id) {
            localStorage.removeItem('portal_session');
            return null;
          }
          return prev;
        });
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'admin_users' }, ({ old: row }) => {
        setCurrentUser(prev => {
          if (prev && prev.id === row.id) {
            localStorage.removeItem('portal_session');
            return null;
          }
          return prev;
        });
      })
      .subscribe();

    return () => supabase.removeChannel(accountWatcher);
  }, []);

  useEffect(() => {
    const handleStorageSync = (e) => {
      if (e.key === 'portal_offices' && e.newValue) setOffices(JSON.parse(e.newValue));
      if (e.key === 'portal_office_categories' && e.newValue) setOfficeCategories(JSON.parse(e.newValue));
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  // Force a hard refetch of the students list and requirements when the tab is brought back into focus
  // This prevents the UI from becoming stale if the browser suspends the WebSocket connection while in the background.
  useEffect(() => {
    const handleVisibilityChange = () => {
      // Guard: only refetch if a user is actually logged in
      if (document.visibilityState === 'visible' && currentUserRef.current) {
        const isPrivileged = currentUserRef.current.roleType !== 'Student';
        const isStudent = currentUserRef.current.roleType === 'Student';

        const studentsQuery = isPrivileged 
          ? supabase.from('students').select('*') 
          : (isStudent ? supabase.from('students').select('*').eq('id', currentUserRef.current.id) : Promise.resolve({ data: [] }));

        Promise.all([
          studentsQuery,
          supabase.from('requirements').select('*')
        ]).then(([studentsRes, reqsRes]) => {
          if (!studentsRes.error && studentsRes.data) {
            setStudents(studentsRes.data);
          }
          if (!reqsRes.error && reqsRes.data) {
            setRequirements(reqsRes.data);
          }
        }).catch(err => {
          console.error('Error recovering state on visibility change:', err);
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Cache for client info (IP fetch is async, cache after first call)
  const clientInfoCache = useRef(null);

  const getClientInfo = async () => {
    if (clientInfoCache.current) return clientInfoCache.current;
    const ua = navigator.userAgent;
    // Browser
    let browser = 'Unknown';
    if (/Edg\//.test(ua)) browser = 'Microsoft Edge';
    else if (/OPR\//.test(ua)) browser = 'Opera';
    else if (/Chrome\//.test(ua)) browser = 'Google Chrome';
    else if (/Firefox\//.test(ua)) browser = 'Mozilla Firefox';
    else if (/Safari\//.test(ua)) browser = 'Safari';
    // OS
    let os = 'Unknown';
    if (/Windows/.test(ua)) os = 'Windows';
    else if (/Mac/.test(ua)) os = 'macOS';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/iPhone|iPad/.test(ua)) os = 'iOS';
    else if (/Linux/.test(ua)) os = 'Linux';
    // Device
    const isMobile = /Mobi|Android|iPhone|iPad/.test(ua);
    const device = isMobile ? 'Mobile' : 'Desktop';
    // IP
    let ip_address = 'Unavailable';
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch('https://api.ipify.org?format=json', { signal: controller.signal });
        if (res.ok) {
          const data = await res.json();
          if (data?.ip) ip_address = data.ip;
        }
      } finally {
        clearTimeout(timeoutId);
      }
    } catch {
      // Ignore error and leave ip_address as 'Unavailable'
    }
    const info = { browser, os, device, ip_address };
    clientInfoCache.current = info;
    return info;
  };

  const logAction = async (user, action, details = '') => {
    if (!user) return;
    const { browser, os, device, ip_address } = await getClientInfo();
    const { error } = await supabase.from('audit_logs').insert([{
      user_name: user.name || user.id || 'Unknown',
      user_role: user.roleType || 'Unknown',
      user_id: user.id || user.email || '',
      action,
      details,
      ip_address,
      device,
      browser,
      os
    }]);
    if (error) {
      console.error('[AppContext] logAction insert failed:', error.message);
    }
  };


  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      try {
        const isPrivileged = currentUserRef.current && currentUserRef.current.roleType !== 'Student';
        const isStudent = currentUserRef.current && currentUserRef.current.roleType === 'Student';

        const fetchResults = await Promise.allSettled([
          isPrivileged ? supabase.from('students').select('*') : (isStudent ? supabase.from('students').select('*').eq('id', currentUserRef.current.id) : Promise.resolve({ data: [] })),
          isPrivileged ? supabase.from('admin_users').select('*') : Promise.resolve({ data: [] }),
          isPrivileged
            ? supabase.from('signatories').select('id, email, name, role, office, dept_code, password, secret_key')
            : (isStudent ? supabase.from('signatories').select('id, role, office, dept_code') : Promise.resolve({ data: [] })),
          supabase.from('courses').select('id, name, code'),
          supabase.from('departments').select('*'),
          supabase.from('department_courses').select('*'),
          supabase.from('requirements').select('*'),
          supabase.from('eligible_students').select('*'),
          isPrivileged ? supabase.from('validators').select('*') : Promise.resolve({ data: [] })
        ]);

        if (!isMounted) return;

        const [
          stRes, adminRes, sigRes, 
          cRes, dRes, dcRes, reqRes, eligRes, valRes
        ] = fetchResults;

        // Extract data and log errors if any
        if (stRes.status === 'fulfilled' && !stRes.value.error) setStudents(stRes.value.data);
        else if (stRes.status === 'fulfilled' && stRes.value.error) console.warn('Students restricted:', stRes.value.error.message);

        if (adminRes.status === 'fulfilled' && !adminRes.value.error) {
          setAdminUsers(adminRes.value.data);
        }
        if (sigRes.status === 'fulfilled' && !sigRes.value.error) {
          setSignatories(sigRes.value.data);
        }
        if (valRes.status === 'fulfilled' && !valRes.value.error) {
          setValidators(valRes.value.data || []);
        } else if (valRes.status === 'fulfilled' && valRes.value.error) {
          console.error('[AppContext] validators fetch error:', valRes.value.error.message, valRes.value.error);
          // Fallback: try direct fetch
          supabase.from('validators').select('*').then(({ data, error }) => {
            if (!error && data) { setValidators(data); }
            else console.error('[AppContext] validators fallback also failed:', error?.message);
          });
        } else if (valRes.status === 'rejected') {
          console.error('[AppContext] validators promise rejected:', valRes.reason);
        }
        if (cRes.status === 'fulfilled' && !cRes.value.error) setCourses(cRes.value.data);

        const dData = dRes.status === 'fulfilled' && !dRes.value.error ? (dRes.value.data || []) : [];
        const dcData = dcRes.status === 'fulfilled' && !dcRes.value.error ? (dcRes.value.data || []) : [];
        if (dRes.status === 'fulfilled' && !dRes.value.error) {
          setDepartments(mapDepartmentsFromDb(dData, dcData));
        } else if (dRes.status === 'fulfilled' && dRes.value.error) {
          console.error('[AppContext] departments fetch error:', dRes.value.error.message);
        }
        if (dcRes.status === 'fulfilled' && dcRes.value.error) {
          console.warn('[AppContext] department_courses fetch error:', dcRes.value.error.message);
        }

        if (reqRes.status === 'fulfilled' && !reqRes.value.error) setRequirements(reqRes.value.data);
        if (eligRes.status === 'fulfilled' && !eligRes.value.error) {
          const normalized = normalizeEligibleList(eligRes.value.data);
          setEligibleStudents(normalized);
          eligibleTableExists.current = normalized.length > 0;
        } else if (eligRes.status === 'fulfilled' && eligRes.value.error) {
          console.error('[AppContext] eligible_students fetch error:', eligRes.value.error.message);
        }
        setIsInitialized(true);
      } catch (error) {
        console.error('Error fetching data from Supabase:', error);
        // App continues with empty data - user can still login
        setIsInitialized(true);
      }
    };
    
    fetchData();

    // ── OPTIMIZED REAL-TIME SUBSCRIPTIONS (Consolidated & Debounced) ──
    
    // Helper: Flush pending student updates
    const flushStudentUpdates = () => {
      if (studentUpdateBatch.current.size === 0) return;
      // IMPORTANT: Snapshot the Map BEFORE clearing it.
      // The setStudents updater function runs asynchronously; if we clear the Map
      // before the updater runs, it will see an empty Map and apply no changes.
      const snapshot = new Map(studentUpdateBatch.current);
      studentUpdateBatch.current.clear();
      setStudents(prev => {
        const existingIds = new Set(prev.map(s => s.id));
        const updated = prev.map(s => (snapshot.has(s.id) ? { ...s, ...snapshot.get(s.id) } : s));
        const inserts = Array.from(snapshot.values()).filter(u => !existingIds.has(u.id));
        return inserts.length > 0 ? [...updated, ...inserts] : updated;
      });
    };

    // Debounced student update processor
    const scheduleStudentUpdate = (studentData) => {
      const cu = currentUserRef.current;
      if (!cu) return;
      if (cu.roleType === 'Student' && cu.id !== studentData.id) return;
      studentUpdateBatch.current.set(studentData.id, studentData);
      
      // Also sync currentUser if this is the logged-in student
      // Use currentUserRef to avoid stale closure over currentUser from mount-time
      if (cu.id === studentData.id && cu.roleType === 'Student') {
        setCurrentUser(prev => prev ? { ...prev, ...studentData } : null);
      }
      
      if (studentUpdateTimeout.current) {
        clearTimeout(studentUpdateTimeout.current);
      }
      
      studentUpdateTimeout.current = setTimeout(() => {
        flushStudentUpdates();
      }, 150); // Batch updates within 150ms window
    };
    
    // Consolidated real-time subscription for all dynamic/frequently-changing and configuration data
    const rtSystemUpdatesChannel = supabase
      .channel('rt-system-updates')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'students' }, ({ new: row }) => {
        scheduleStudentUpdate(row);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'students' }, ({ new: row }) => {
        scheduleStudentUpdate(row);
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'students' }, ({ old: row }) => {
        setStudents(prev => prev.filter(s => s.id !== row.id));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'validators' }, ({ new: row }) => {
        if (!currentUserRef.current || currentUserRef.current.roleType === 'Student') return;
        setValidators(prev => prev.find(v => v.id === row.id) ? prev : [...prev, row]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'validators' }, ({ new: row }) => {
        if (!currentUserRef.current || currentUserRef.current.roleType === 'Student') return;
        setValidators(prev => prev.map(v => v.id === row.id ? row : v));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'validators' }, ({ old: row }) => {
        if (!currentUserRef.current || currentUserRef.current.roleType === 'Student') return;
        setValidators(prev => prev.filter(v => v.id !== row.id));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'signatories' }, ({ new: row }) => {
        if (!currentUserRef.current) return;
        const safeRow = currentUserRef.current.roleType === 'Student'
          ? { id: row.id, role: row.role, office: row.office, dept_code: row.dept_code }
          : row;
        setSignatories(prev => prev.find(s => s.id === safeRow.id) ? prev : [...prev, safeRow]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'signatories' }, ({ new: row }) => {
        if (!currentUserRef.current) return;
        const safeRow = currentUserRef.current.roleType === 'Student'
          ? { id: row.id, role: row.role, office: row.office, dept_code: row.dept_code }
          : row;
        setSignatories(prev => prev.map(s => s.id === safeRow.id ? safeRow : s));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'signatories' }, ({ old: row }) => {
        if (!currentUserRef.current) return;
        setSignatories(prev => prev.filter(s => s.id !== row.id));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_users' }, ({ new: row }) => {
        if (!currentUserRef.current || currentUserRef.current.roleType === 'Student') return;
        setAdminUsers(prev => prev.find(a => a.id === row.id) ? prev : [...prev, row]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'admin_users' }, ({ new: row }) => {
        if (!currentUserRef.current || currentUserRef.current.roleType === 'Student') return;
        setAdminUsers(prev => prev.map(a => a.id === row.id ? row : a));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'admin_users' }, ({ old: row }) => {
        if (!currentUserRef.current || currentUserRef.current.roleType === 'Student') return;
        setAdminUsers(prev => prev.filter(a => a.id !== row.id));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'requirements' }, ({ new: row }) => {
        console.log('🔔 REALTIME: New requirement INSERT event received:', row);
        setRequirements(prev => prev.find(r => r.id === row.id) ? prev : [...prev, row]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'requirements' }, ({ new: row }) => {
        console.log('🔔 REALTIME: Requirement UPDATE event received:', row);
        setRequirements(prev => prev.map(r => r.id === row.id ? row : r));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'requirements' }, ({ old: row }) => {
        console.log('🔔 REALTIME: Requirement DELETE event received:', row);
        setRequirements(prev => prev.filter(r => r.id !== row.id));
      })
      // Course and department updates with debouncing
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courses' }, () => {
        if (coursesRefreshTimeout.current) clearTimeout(coursesRefreshTimeout.current);
        coursesRefreshTimeout.current = setTimeout(async () => {
          const { data } = await supabase.from('courses').select('id, name, code');
          if (data) setCourses(data);
        }, 300);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'departments' }, () => {
        refreshDepartmentsWithDebounce();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'department_courses' }, () => {
        refreshDepartmentsWithDebounce();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'app_settings' }, ({ new: row }) => {
        if (row.id === 1) {
          if (row.signing_enabled !== undefined) setSigningEnabled(row.signing_enabled);
          if (row.offices) setOffices(row.offices);
          if (row.office_categories) setOfficeCategories(row.office_categories);
          if (row.year_levels && row.year_levels.length > 0) setYearLevels(row.year_levels);
          if (row.office_dependencies !== undefined) setOfficeDependencies(row.office_dependencies);
        }
      })
      .subscribe((status) => {
        console.log(`📡 Realtime channel status: ${status}`);
        if (status === 'SUBSCRIBED') {
          console.log('✅ Realtime subscription ACTIVE - listening for changes on all tables');
        } else if (status === 'CLOSED') {
          console.warn('⚠️ Realtime subscription CLOSED - attempting to reconnect...');
        }
      });

    const refreshDepartmentsWithDebounce = () => {
      if (deptRefreshTimeout.current) clearTimeout(deptRefreshTimeout.current);
      deptRefreshTimeout.current = setTimeout(async () => {
        const [{ data: dData, error: dErr }, { data: dcData, error: dcErr }] = await Promise.all([
          supabase.from('departments').select('*'),
          supabase.from('department_courses').select('*'),
        ]);
        if (dErr) {
          console.error('[AppContext] refreshDepartments:', dErr.message);
          return;
        }
        setDepartments(mapDepartmentsFromDb(dData || [], dcErr ? [] : (dcData || [])));
      }, 300);
    };
      
    return () => {
      isMounted = false;
      if (studentUpdateTimeout.current) clearTimeout(studentUpdateTimeout.current);
      flushStudentUpdates(); // Flush any pending updates before cleanup
      if (coursesRefreshTimeout.current) clearTimeout(coursesRefreshTimeout.current);
      if (deptRefreshTimeout.current) clearTimeout(deptRefreshTimeout.current);
      supabase.removeChannel(rtSystemUpdatesChannel);
    };
  }, []);

  // triggerGlobalSync: Refetch requirements as fallback when Realtime might have missed something
  const triggerGlobalSync = async () => {
    console.log('🔄 Triggering global sync for requirements...');
    try {
      const { data, error } = await supabase.from('requirements').select('*');
      if (error) {
        console.error('❌ Sync error:', error);
        return;
      }
      if (data) {
        console.log('✅ Synced requirements from database:', data.length, 'total');
        setRequirements(data);
      }
    } catch (err) {
      console.error('Error during global sync:', err);
    }
  };

  const refreshDepartments = useCallback(async () => {
    const [{ data: dData, error: dErr }, { data: dcData, error: dcErr }] = await Promise.all([
      supabase.from('departments').select('*'),
      supabase.from('department_courses').select('*'),
    ]);
    if (dErr) return { error: dErr };
    setDepartments(mapDepartmentsFromDb(dData || [], dcErr ? [] : (dcData || [])));
    return { error: dcErr || null };
  }, []);

  const refreshEligibleStudents = useCallback(async () => {
    const { data, error } = await supabase.from('eligible_students').select('*');
    if (error) {
      console.error('[AppContext] refreshEligibleStudents:', error.message);
      return { data: [], error };
    }
    const normalized = normalizeEligibleList(data);
    setEligibleStudents(normalized);
    eligibleTableExists.current = normalized.length > 0;
    return { data: normalized, error: null };
  }, []);

  // Helper: Check if an office is locked based on dependencies
  const isOfficeLocked = (office, clearances = {}, deptCode = '') => {
    if (!officeDependencies || !officeDependencies[office]) return false;
    const deps = officeDependencies[office];
    if (!Array.isArray(deps) || deps.length === 0) return false;
    const safeClearances = clearances || {};
    return deps.some(dep => {
      if (deptCode) {
        return !isOfficeClearedForStudent(safeClearances, dep, deptCode);
      }
      if (safeClearances[dep] === 'Cleared') return false;
      const scopedCleared = Object.keys(safeClearances).some(
        k => k.endsWith(` ${dep}`) && safeClearances[k] === 'Cleared'
      );
      return !scopedCleared;
    });
  };

  // Helper: Get list of offices that must be signed before a given office
  const getOfficeDependencyList = (office) => {
    if (!officeDependencies || !officeDependencies[office]) return [];
    return officeDependencies[office] || [];
  };

  return (
    <AppContext.Provider value={{
      darkMode, setDarkMode, signingEnabled, setSigningEnabled,
      courses, setCourses, departments, setDepartments, yearLevels, setYearLevels, students, setStudents,
      offices, setOffices, officeCategories, setOfficeCategories, officeDependencies, setOfficeDependencies, signatories, setSignatories, validators, setValidators, requirements, setRequirements,
      adminUsers, setAdminUsers, eligibleStudents, setEligibleStudents, currentUser, setCurrentUser,
      isInitialized,
      toast, showToast, triggerGlobalSync, refreshDepartments, refreshEligibleStudents, showConfirm, logAction, isOfficeLocked, getOfficeDependencyList,
      userPassword, setUserPassword
    }}>
      <div className={`${darkMode ? 'dark' : ''} min-h-screen transition-colors duration-300 relative bg-white dark:bg-slate-950`}>
        {children}
        {confirmDialog && (
          <Modal 
             isOpen={true}
             isDark={darkMode}
             title={confirmDialog.title} 
             text={confirmDialog.message} 
             confirmText="Yes, Proceed" 
             onConfirm={confirmDialog.onConfirm} 
             onCancel={confirmDialog.onCancel} 
             isDanger={confirmDialog.isDanger}
          />
        )}
        {toast && (
          <ToastPortal isDark={darkMode}>
            <div className="fixed top-6 left-1/2 -translate-x-1/2 pointer-events-none w-full max-w-md px-4 flex justify-center">
              <div
                className={`pointer-events-auto relative w-full overflow-hidden rounded-2xl border backdrop-blur-md flex items-center gap-3 px-5 py-4 shadow-2xl ${
                  isExiting ? 'animate-toast-out' : 'animate-toast'
                } ${
                  toast.type === 'success'
                    ? 'bg-emerald-50/95 border-emerald-300/80 text-emerald-900 shadow-emerald-500/20 dark:bg-emerald-950/90 dark:border-emerald-600/60 dark:text-emerald-50 dark:shadow-emerald-500/10'
                    : 'bg-rose-50/95 border-rose-300/80 text-rose-900 shadow-rose-500/20 dark:bg-rose-950/90 dark:border-rose-600/60 dark:text-rose-50 dark:shadow-rose-500/10'
                }`}
              >
                <div
                  className={`absolute inset-0 pointer-events-none animate-toast-shimmer ${
                    toast.type === 'success'
                      ? 'bg-gradient-to-r from-transparent via-emerald-200/40 to-transparent dark:via-emerald-400/10'
                      : 'bg-gradient-to-r from-transparent via-rose-200/40 to-transparent dark:via-rose-400/10'
                  }`}
                />
                <div
                  className={`relative shrink-0 w-10 h-10 rounded-xl flex items-center justify-center animate-toast-icon ${
                    toast.type === 'success'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                  }`}
                >
                  {toast.type === 'success' ? <CheckCircleIcon className="w-6 h-6" /> : <XCircleIcon className="w-6 h-6" />}
                </div>
                <span className="relative font-bold text-sm leading-snug pr-1">{toast.message}</span>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/5 dark:bg-white/5">
                  <div
                    className={`h-full ${toast.type === 'success' ? 'bg-emerald-500' : 'bg-rose-500'} ${
                      isExiting ? 'w-0' : 'animate-toast-progress'
                    }`}
                  />
                </div>
              </div>
            </div>
          </ToastPortal>
        )}
      </div>
    </AppContext.Provider>
  );
};

// --- REUSABLE COMPONENTS ---
