const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');

const envContent = fs.readFileSync('.env.local', 'utf8');
let url = '';
let key = '';

envContent.split('\n').forEach(line => {
  if (line.includes('VITE_SUPABASE_URL=')) url = line.split('=')[1].trim().replace(/['"]/g, '');
  if (line.includes('VITE_SUPABASE_ANON_KEY=')) key = line.split('=')[1].trim().replace(/['"]/g, '');
});

const supabase = createClient(url, key);

async function testUpdate() {
  console.log('Testing direct table update...');
  
  // Try to update a student's requirement_approvals directly
  const { data: student, error: err1 } = await supabase.from('students').select('*').eq('id', '202618').single();
  if (err1) { console.error('Fetch error:', err1); return; }
  
  const currentApprovals = student.requirement_approvals || {};
  const newApprovals = { ...currentApprovals, 'Dept. Treasurer': 'Approved' };
  
  const { error: err2 } = await supabase.from('students').update({ requirement_approvals: newApprovals }).eq('id', '202618');
  console.log('Update result error:', err2);
}

testUpdate();
