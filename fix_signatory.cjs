const fs = require('fs');
const file = 'src/pages/signatory/SignatoryStudentsPage.jsx';
let c = fs.readFileSync(file, 'utf8');

// Fix 1: wrap validator td with officeHasValidator and use direct field access
const oldValidatorCell = "                     <td className=\"p-4\">{(() => {\r\n                       const validatorApproved = isValidatorApproved(s);";
const newValidatorCell = "                     {officeHasValidator && <td className=\"p-4\">{(() => {\r\n                       const validatorApproved = s.requirement_approvals?.[currentUser?.office] === 'Approved';";
c = c.replace(oldValidatorCell, newValidatorCell);

// Fix 2: close the conditional wrapper on the validator td closing tag
const oldClose = "                     })()}</td>\r\n                     <td className=\"p-4\">{(() => {\r\n                       const isSigned = getCurrentClearanceStatus(s) === 'Cleared';\r\n                        return";
const newClose = "                     })()}</td>}\r\n                     <td className=\"p-4\">{(() => {\r\n                       const isSigned = getCurrentClearanceStatus(s) === 'Cleared';\r\n                        return";
c = c.replace(oldClose, newClose);

// Fix 3: add officeHasValidator to gate check in action cell
c = c.replace(
  "                       if (!validatorApproved && !isSigned) {",
  "                       if (officeHasValidator && !validatorApproved && !isSigned) {"
);

fs.writeFileSync(file, c, 'utf8');
console.log('All fixes applied. Occurrences fixed:', [oldValidatorCell, oldClose].map(s => c.includes(s) ? 'NOT FOUND' : 'replaced'));
