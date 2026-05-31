export const TEST_STUDENT_PREFIX = 'TEST-';
export const TEST_STUDENT_PASSWORD = 'Test1234!';
export const TEST_STUDENT_COUNT = 100;

const COURSES = [
  { code: 'BSCS', dept: 'CSD' },
  { code: 'BSIT', dept: 'CSD' },
  { code: 'BSBA', dept: 'BMED' },
  { code: 'BSA', dept: 'AED' },
  { code: 'BSCRIM', dept: 'CCJE' },
  { code: 'BSHM', dept: 'CIHM' },
  { code: 'BSCPE', dept: 'CPED' },
  { code: 'BSED', dept: 'ASTED' },
];

const FIRST_NAMES = [
  'Alex', 'Jordan', 'Casey', 'Riley', 'Morgan', 'Taylor', 'Jamie', 'Quinn',
  'Avery', 'Blake', 'Cameron', 'Drew', 'Emery', 'Finley', 'Harper', 'Indigo',
  'Jesse', 'Kai', 'Logan', 'Marley', 'Noel', 'Parker', 'Reese', 'Skyler',
];

const LAST_NAMES = [
  'Santos', 'Reyes', 'Cruz', 'Garcia', 'Torres', 'Flores', 'Ramos', 'Mendoza',
  'Aquino', 'Bautista', 'Castillo', 'Domingo', 'Evangelista', 'Fernandez', 'Gonzales',
  'Herrera', 'Ignacio', 'Jimenez', 'Lopez', 'Navarro', 'Ocampo', 'Pascual', 'Quintos', 'Rivera',
];

const YEAR_LEVELS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

export const isTestStudentId = (id) => String(id || '').startsWith(TEST_STUDENT_PREFIX);

const padTestId = (n) => `${TEST_STUDENT_PREFIX}${String(n).padStart(4, '0')}`;

export function buildTestStudentRecord(n, passwordHash) {
  const firstname = FIRST_NAMES[(n - 1) % FIRST_NAMES.length];
  const lastname = LAST_NAMES[(n - 1) % LAST_NAMES.length];
  const middlename = String.fromCharCode(65 + ((n - 1) % 26));
  const courseInfo = COURSES[(n - 1) % COURSES.length];
  const yearLevel = YEAR_LEVELS[(n - 1) % YEAR_LEVELS.length];
  const signupDate = new Date().toISOString().split('T')[0];
  const exp = new Date();
  exp.setFullYear(exp.getFullYear() + 1);

  return {
    id: padTestId(n),
    name: `${firstname} ${middlename} ${lastname}`,
    firstname,
    middlename,
    lastname,
    dob: `200${n % 6}-0${(n % 9) + 1}-15`,
    gender: n % 2 === 0 ? 'Male' : 'Female',
    yearLevel,
    course: courseInfo.code,
    dept: courseInfo.dept,
    email: `test${String(n).padStart(4, '0')}@svci-test.local`,
    password: passwordHash,
    signup_date: signupDate,
    expiration_date: exp.toISOString().split('T')[0],
    account_status: 'Active',
    status: 'PENDING',
    office_clearances: {},
  };
}

export function buildTestStudents(passwordHash, existingIds = new Set(), count = TEST_STUDENT_COUNT) {
  const records = [];
  for (let n = 1; n <= count; n++) {
    const id = padTestId(n);
    if (!existingIds.has(id)) records.push(buildTestStudentRecord(n, passwordHash));
  }
  return records;
}

export function paginateList(list, page, itemsPerPage) {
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
}
