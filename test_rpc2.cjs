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

async function checkRPC() {
  // Try changing the user role to "Validator" and test again
  console.log('Changing role to Validator...');
  await supabase.from('admin_users').update({ role: 'Validator' }).eq('email', 'aed.treasurer.validator@svc.com');
  
  console.log('Testing RPC directly...');
  const { data, error } = await supabase.rpc('verify_and_validate_requirements', {
    p_validator_email: 'aed.treasurer.validator@svc.com',
    p_student_id: '202618',
    p_entered_key: '1|AED',
    p_office_name: 'Dept. Treasurer',
    p_action: 'Approved'
  });
  console.log('RPC Test Result (Role = Validator):', { data, error });
  
  // Revert
  await supabase.from('admin_users').update({ role: 'Dept. Treasurer' }).eq('email', 'aed.treasurer.validator@svc.com');
}

checkRPC();
