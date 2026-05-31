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
  // Show all students with ALL their field values
  const { data: students, error } = await supabase.from('students').select('*');
  if (error) { console.error(error); return; }

  console.log(`Total students: ${students.length}\n`);
  students.forEach(s => {
    console.log(`ID: ${s.id}`);
    console.log(`  name:       "${s.name}"`);
    console.log(`  dept:       "${s.dept}"`);
    console.log(`  department: "${s.department}"`);
    console.log(`  course:     "${s.course}"`);
    console.log(`  yearLevel:  "${s.yearLevel || s.year_level}"`);
    console.log('');
  });

  // Show all validators
  const { data: validators } = await supabase.from('validators').select('*');
  console.log(`\nTotal validators: ${validators?.length || 0}`);
  validators?.forEach(v => {
    console.log(`  ID: ${v.id}, email: ${v.email}, role: "${v.role}", dept_code: "${v.dept_code || 'NONE'}", office: "${v.office}"`);
  });

  // Show all signatories
  const { data: signatories } = await supabase.from('signatories').select('id, email, name, role, office, dept_code');
  console.log(`\nTotal signatories: ${signatories?.length || 0}`);
  signatories?.forEach(sig => {
    console.log(`  ID: ${sig.id}, email: ${sig.email}, role: "${sig.role}", dept_code: "${sig.dept_code || 'NONE'}", office: "${sig.office}"`);
  });
}

run();
