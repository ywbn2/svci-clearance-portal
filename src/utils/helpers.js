const parseLocalDate = (dateStr) => {
  if (!dateStr) return null;
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const [y, m, d] = dateStr.trim().split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) return null;
  parsed.setHours(0, 0, 0, 0);
  return parsed;
};

export const YEAR_DAYS = { '1st Year': 880, '2nd Year': 660, '3rd Year': 440, '4th Year': 220, '5th Year': 220 };
export const computeExpirationDate = (signupDate, yearLevel) => {
  const days = YEAR_DAYS[yearLevel] || 880;
  const d = parseLocalDate(signupDate) || new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
export const getAccountStatus = (student) => {
  if (student.account_status && student.account_status !== 'Active') return student.account_status;
  if (!student.expiration_date) return 'Active';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = parseLocalDate(student.expiration_date);
  if (!exp) return 'Active';
  if (exp < today) return 'Expired';
  return 'Active';
};
export const getRemainingDays = (expDate) => {
  if (!expDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = parseLocalDate(expDate);
  if (!exp) return null;
  return Math.round((exp - today) / (1000 * 60 * 60 * 24));
};
// ────────────────────────────────────────────────────────────────
const cleanDeptValue = (val) => {
  const s = (val || '').trim();
  return s.toLowerCase() === 'undefined' ? '' : s;
};

/** Department code for filters/display — matches admin StudentsPage logic. */
export const getDepartmentCodeForCourse = (courseCode, departments = []) => {
  const dept = departments.find(d => (d.assignedCourses || []).includes(courseCode));
  return dept?.code || 'Unassigned';
};

export const getDepartmentForCourse = (courseCode, departments = []) => {
  return departments.find(d => (d.assignedCourses || []).includes(courseCode)) || null;
};

export const resolveStudentDeptCode = (student, departments = []) => {
  if (!student) return '';
  const fromCourse = getDepartmentForCourse(student.course, departments);
  if (fromCourse?.code) return fromCourse.code;
  const raw = cleanDeptValue(student.dept) || cleanDeptValue(student.department);
  if (!raw) return '';
  const matched = departments.find(
    d => (d.code || '').trim().toLowerCase() === raw.toLowerCase() || (d.name || '').trim().toLowerCase() === raw.toLowerCase()
  );
  return matched ? matched.code : raw;
};

export const isFirstYearStudent = (yearLevel) => {
  const v = String(yearLevel || '').trim().toLowerCase();
  return v.includes('1st') || v === '1';
};

export const isOfficeApplicableToStudent = (office, student) => {
  if (office === 'ROTC/CWTS') {
    return isFirstYearStudent(student?.yearLevel || student?.year_level);
  }
  return true;
};

export const getEffectiveOfficesForStudent = (student, offices = [], departments = [], signatories = []) => {
  const sCode = resolveStudentDeptCode(student, departments).toLowerCase();
  const deptOff = sCode
    ? (signatories || [])
        .filter(sig => (sig.dept_code || '').trim().toLowerCase() === sCode)
        .map(sig => sig.office)
        .filter(Boolean)
    : [];
  const merged = [...new Set([...(offices || []), ...deptOff])];
  return merged.filter(o => isOfficeApplicableToStudent(o, student));
};

export const isStudentInDepartmentScope = (student, deptCode, departments = []) => {
  const cleanTarget = cleanDeptValue(deptCode).toLowerCase();
  if (!cleanTarget) return true;
  const resolved = resolveStudentDeptCode(student, departments).toLowerCase();
  return resolved === cleanTarget;
};

/** Resolve whether an office is cleared for a student, preferring the exact dept-scoped key. */
export const getOfficeClearanceStatus = (clearances, office, deptCode = '') => {
  const safe = clearances || {};
  const cleanCode = cleanDeptValue(deptCode);
  if (cleanCode) {
    const scopedKey = `${cleanCode} ${office}`;
    if (Object.prototype.hasOwnProperty.call(safe, scopedKey)) {
      return safe[scopedKey] || 'Pending';
    }
  }
  if (Object.prototype.hasOwnProperty.call(safe, office)) {
    return safe[office] || 'Pending';
  }
  return 'Pending';
};

export const isOfficeClearedForStudent = (clearances, office, deptCode = '') => {
  return getOfficeClearanceStatus(clearances, office, deptCode) === 'Cleared';
};

export const getRequirementApprovalKey = (office, deptCode = '') => {
  const cleanCode = cleanDeptValue(deptCode);
  return cleanCode ? `${cleanCode} ${office}` : office;
};

export const getRequirementApprovalStatus = (approvals, office, deptCode = '') => {
  const safe = approvals || {};
  const cleanCode = cleanDeptValue(deptCode);
  if (cleanCode) {
    const scopedKey = `${cleanCode} ${office}`;
    if (Object.prototype.hasOwnProperty.call(safe, scopedKey)) {
      return safe[scopedKey] || 'Pending';
    }
  }
  if (Object.prototype.hasOwnProperty.call(safe, office)) {
    return safe[office] || 'Pending';
  }
  return 'Pending';
};

export const isRequirementOverridden = (approvals, office, deptCode = '') => {
  const safe = approvals || {};
  const cleanCode = cleanDeptValue(deptCode);
  if (cleanCode && Object.prototype.hasOwnProperty.call(safe, `${cleanCode} ${office}_overridden`)) {
    return Boolean(safe[`${cleanCode} ${office}_overridden`]);
  }
  return Boolean(safe[`${office}_overridden`]);
};

/** Toggle department filter and sync linked course chips (admin StudentsPage behavior). */
export const getDeptFilterToggleNext = (deptCode, departments, activeDeptFilters, activeCourseFilters) => {
  const deptObj = departments.find(d => d.code === deptCode);
  const deptCourses = deptObj?.assignedCourses || [];

  if (activeDeptFilters.includes(deptCode)) {
    const remainingDepts = activeDeptFilters.filter(d => d !== deptCode);
    const coursesStillNeeded = new Set(
      departments.filter(d => remainingDepts.includes(d.code)).flatMap(d => d.assignedCourses || [])
    );
    return {
      activeDeptFilters: remainingDepts,
      activeCourseFilters: activeCourseFilters.filter(
        c => !deptCourses.includes(c) || coursesStillNeeded.has(c)
      ),
    };
  }
  return {
    activeDeptFilters: [...activeDeptFilters, deptCode],
    activeCourseFilters: [
      ...activeCourseFilters,
      ...deptCourses.filter(c => !activeCourseFilters.includes(c)),
    ],
  };
};

export const getScopedOfficeName = (office, deptCode) => {
  if (!deptCode || !office) return office;

  // Short prefix: "Dept. Adviser" → "AED Adviser"
  if (office.startsWith('Dept. ')) return `${deptCode} ${office.replace('Dept. ', '')}`;
  // Full word prefix: "Department Adviser" → "AED Adviser"
  if (office.startsWith('Department ')) return `${deptCode} ${office.replace('Department ', '')}`;
  // Dean's Office variants
  if (office === "Dean's Office") return `${deptCode} Dean's Office`;
  if (office === "Department Dean") return `${deptCode} Dean`;
  return office;
};

export const paginateList = (list, page, itemsPerPage) => {
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / itemsPerPage));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * itemsPerPage;
  return {
    items: list.slice(start, start + itemsPerPage),
    total,
    totalPages,
    currentPage: safePage,
    startIndex: total === 0 ? 0 : start + 1,
    endIndex: Math.min(safePage * itemsPerPage, total),
  };
};

// ────────────────────────────────────────────────────────────────