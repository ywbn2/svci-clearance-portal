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

async function testSignatory() {
  console.log('Fetching a signatory...');
  const { data: sigs, error: err1 } = await supabase.from('signatories').select('*').limit(1);
  if (err1 || !sigs.length) { console.error('No signatory found'); return; }
  
  const sig = sigs[0];
  console.log('Testing RPC for signatory:', sig.email);
  const { data, error } = await supabase.rpc('verify_and_sign_clearance', {
    p_signatory_email: sig.email,
    p_student_id: '202618',
    p_entered_key: sig.secret_key,
    p_office_name: sig.office,
    p_action: 'Cleared'
  });
  console.log('RPC result:', { data, error });
}

testSignatory();
