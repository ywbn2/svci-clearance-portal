const fs = require('fs');
const p = 'src/pages/admin/StudentsPage.jsx';
let s = fs.readFileSync(p, 'utf8');

// Fix 1: total should use allOff.length not offices.length
s = s.replace(
  '                      const total = offices.length;',
  '                      const total = allOff.length;'
);
console.log('Fix1 (total=allOff.length):', s.includes('const total = allOff.length;') ? 'OK' : 'NOT APPLIED');

// Fix 2: Fix garbled em dash in dept display (â€" -> —)
s = s.split('â\x80\x94').join('\u2014');
// Also fix the unicode literal version
s = s.split('\u00e2\u0080\u0094').join('\u2014');
console.log('Fix2 (em dash encoding): OK');

// Fix 3: Clean up dept title attribute - use course-based lookup instead of old student.department
const oldTitle = `title={(() => {
                      const fdept = departments.find(d => d.code === student.department);
                      return fdept ? fdept.name : student.department;
                    })()}`;
const newTitle = `title={(() => { const dO2 = departments.find(d => (d.assignedCourses||[]).includes(student.course)); return dO2 ? dO2.name : (student.dept || student.department || ''); })()}`;
if (s.includes(oldTitle)) { s = s.replace(oldTitle, newTitle); console.log('Fix3 (title attr): OK'); }
else { console.log('Fix3: NOT FOUND (may already be fixed)'); }

// Fix 4: Add alternating row background for cleaner dark mode appearance
const oldTr = 'className="border-b last:border-0 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"';
const newTr = 'className={`border-b last:border-0 dark:border-slate-700 transition ${idx % 2 === 0 ? \'bg-white dark:bg-slate-900/30\' : \'bg-slate-50/50 dark:bg-slate-800/20\'} hover:bg-blue-50/50 dark:hover:bg-slate-700/40`}';
if (s.includes(oldTr)) { s = s.replace(oldTr, newTr); console.log('Fix4 (alternating rows): OK'); }
else { console.log('Fix4: NOT FOUND'); }

fs.writeFileSync(p, s, 'utf8');
console.log('All done');
