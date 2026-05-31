const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// Read env values
const envContent = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8');
let url = '';
let key = '';

envContent.split('\n').forEach(line => {
  if (line.includes('VITE_SUPABASE_URL=')) url = line.split('=')[1].trim().replace(/['"]/g, '');
  if (line.includes('VITE_SUPABASE_ANON_KEY=')) key = line.split('=')[1].trim().replace(/['"]/g, '');
});

const supabase = createClient(url, key);

async function run() {
  console.log('Fetching students...');
  const { data: students, error: sErr } = await supabase.from('students').select('*').limit(5);
  if (sErr) console.error('Students error:', sErr);
  
  console.log('Fetching departments...');
  const { data: departments, error: dErr } = await supabase.from('departments').select('*');
  if (dErr) console.error('Departments error:', dErr);

  console.log('Students samples:');
  students?.forEach(s => {
    console.log(`ID: ${s.id}, Name: ${s.name}, Dept: "${s.dept}", Department: "${s.department}", Course: "${s.course}"`);
  });

  console.log('\nDepartments:');
  departments?.forEach(d => {
    console.log(`ID: ${d.id}, Code: "${d.code}", Name: "${d.name}", AssignedCourses:`, d.assigned_courses || d.assignedCourses);
  });
}

run();
