const approvals = {
  "Dean's Office": "Approved",
  "Department Dean": "Approved",
  "Dept. Treasurer": "Pending",
  "Department Treasurer": "Approved"
};

const currentUser = {
  office: "Department Treasurer",
  dept_code: "AED"
};

const validatorsList = [
  {
    id: 'VAL-BD5C2D99',
    name: 'Validator - Dept. Treasurer',
    email: 'aed.treasurer@validator.com',
    password: '123123',
    role: 'Dept. Treasurer',
    office: 'Department Treasurer',
    secret_key: '1',
    dept_code: 'AED'
  }
];

const normalizeOfficeName = (office) => {
  if (!office) return '';
  const normalized = office
    .replace(/^Department /, 'Dept. ')
    .replace(/^Dept\.? /, 'Dept. ')
    .trim();
  return normalized;
};

const currentUserOffice = normalizeOfficeName(currentUser?.office);
const currentUserDeptCode = (currentUser?.dept_code || '').trim().toUpperCase();

const officeHasValidator = (validatorsList || []).some(v => {
  const vOffice = normalizeOfficeName(v.office);
  const vDept = (v.dept_code || '').trim().toUpperCase();
  if (vOffice !== currentUserOffice) return false;
  if (currentUserDeptCode && vDept) return vDept === currentUserDeptCode;
  if (!currentUserDeptCode && !vDept) return true;
  return false;
});

const isValidatorApproved = (student) => {
  if (!officeHasValidator) return true;
  const approvals = student.requirement_approvals || {};
  console.log('approvals:', approvals);
  console.log('currentUserOffice:', currentUserOffice, '=>', approvals[currentUserOffice]);
  console.log('currentUser?.office:', currentUser?.office, '=>', approvals[currentUser?.office]);

  if (approvals[currentUserOffice] === 'Approved') return true;
  if (approvals[currentUser?.office] === 'Approved') return true;

  const matchingValidator = (validatorsList || []).find(v => {
    const vOffice = normalizeOfficeName(v.office);
    const vDept = (v.dept_code || '').trim().toUpperCase();
    if (vOffice !== currentUserOffice) return false;
    if (currentUserDeptCode && vDept) return vDept === currentUserDeptCode;
    if (!currentUserDeptCode && !vDept) return true;
    return false;
  });
  console.log('matchingValidator:', matchingValidator?.office, '=>', approvals[matchingValidator?.office]);
  
  if (matchingValidator && approvals[matchingValidator.office] === 'Approved') return true;
  return false;
};

console.log('Result:', isValidatorApproved({ requirement_approvals: approvals }));
