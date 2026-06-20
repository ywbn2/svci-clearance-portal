export const YEAR_DAYS = { '1st Year': 880, '2nd Year': 660, '3rd Year': 440, '4th Year': 220, '5th Year': 220 };
export const computeExpirationDate = (signupDate, yearLevel) => {
  const days = YEAR_DAYS[yearLevel] || 880;
  const d = new Date(signupDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0]; // YYYY-MM-DD
};
export const getAccountStatus = (student) => {
  if (student.account_status && student.account_status !== 'Active') return student.account_status;
  if (!student.expiration_date) return 'Active';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(student.expiration_date);
  if (isNaN(exp.getTime())) return 'Active';
  if (exp < today) return 'Expired';
  return 'Active';
};
export const getRemainingDays = (expDate) => {
  if (!expDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expDate);
  if (isNaN(exp.getTime())) return null;
  return Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
};
// ────────────────────────────────────────────────────────────────
/** Department code for filters/display — matches admin StudentsPage logic. */
export const getDepartmentCodeForCourse = (courseCode, departments = []) => {
  const dept = departments.find(d => (d.assignedCourses || []).includes(courseCode));
  return dept?.code || 'Unassigned';
};

export const getDepartmentForCourse = (courseCode, departments = []) => {
  return departments.find(d => (d.assignedCourses || []).includes(courseCode)) || null;
};

export const resolveStudentDeptCode = (student, departments = []) => {
  const fromCourse = getDepartmentForCourse(student.course, departments);
  if (fromCourse?.code) return fromCourse.code;
  return (student.dept || student.department || '').trim();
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