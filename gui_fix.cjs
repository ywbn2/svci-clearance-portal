const fs = require('fs');
const p = 'src/pages/admin/StudentsPage.jsx';
let s = fs.readFileSync(p, 'utf8');

// Fix 1: Table Container clipping Action menus - add overflow-y-visible and min-height
const tableContainerOld = 'overflow-x-auto custom-scrollbar';
if (s.includes(tableContainerOld)) {
  s = s.replace(tableContainerOld, 'overflow-x-auto overflow-y-visible custom-scrollbar min-h-[380px]');
}

// Fix 2: Zebra Row striping for cleanliness
const rowOld = 'className="border-b last:border-0 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"';
const rowNew = 'className={`border-b last:border-0 dark:border-slate-700 transition ${idx % 2 === 0 ? "bg-white dark:bg-slate-900/30" : "bg-slate-50/50 dark:bg-slate-800/20"} hover:bg-blue-50/50 dark:hover:bg-slate-700/40`}';
if (s.includes(rowOld)) {
  s = s.replace(rowOld, rowNew);
}

// Fix 3: Department Title Tooltip
const titleOld = `title={(() => {
                      const fdept = departments.find(d => d.code === student.department);
                      return fdept ? fdept.name : student.department;
                    })()}`;
const titleNew = `title={(() => { const dO = departments.find(d => (d.assignedCourses || []).includes(student.course)); return dO ? dO.name : (student.dept || student.department || ''); })()}`;
if (s.includes(titleOld)) {
  s = s.replace(titleOld, titleNew);
}

// Fix 4: Clearance Percentage uses global offices length (bug #17 offset)
const officesOld = 'const total = offices.length;';
if (s.includes(officesOld)) {
  s = s.replace(officesOld, 'const total = allOff.length;');
}

fs.writeFileSync(p, s, 'utf8');
console.log('Fixed visually');
