const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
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

const TEST_KEY = 'signatory_test_key_123';

async function run() {
  console.log('=== SIGNATORY RPC DIAGNOSTIC ===\n');

  // 1. Fetch the signatory
  const { data: sig, error: sigErr } = await supabase
    .from('signatories')
    .select('*')
    .limit(1)
    .single();

  if (sigErr) { console.error('Failed to fetch signatory:', sigErr); return; }
  console.log('Signatory found:');
  console.log(`  id:         ${sig.id}`);
  console.log(`  email:      ${sig.email}`);
  console.log(`  office:     ${sig.office}`);
  console.log(`  dept_code:  ${sig.dept_code}`);
  console.log(`  secret_key: ${sig.secret_key ? sig.secret_key.substring(0, 20) + '...' : 'null'}`);

  // 2. Hash the test key with $2b$ (as bcryptjs does)
  const hash2b = bcrypt.hashSync(TEST_KEY, 10); // will be $2b$...
  console.log(`\nTest plain key: "${TEST_KEY}"`);
  console.log(`$2b$ hash:    ${hash2b}`);

  // 3. Set the signatory's secret_key to this known hash
  const { error: updateErr } = await supabase
    .from('signatories')
    .update({ secret_key: hash2b })
    .eq('id', sig.id);
  if (updateErr) { console.error('Failed to update signatory key:', updateErr.message); return; }
  console.log('\nUpdated signatory secret_key to known $2b$ hash.');

  // 4. Fetch a CSD student
  const { data: students } = await supabase
    .from('students')
    .select('id, name, dept, office_clearances')
    .eq('dept', 'CSD')
    .limit(1);
  const testStudent = students?.[0];
  if (!testStudent) { console.error('No CSD student found'); return; }
  console.log(`\nTest student: ${testStudent.id} - ${testStudent.name}`);
  console.log(`  office_clearances before: ${JSON.stringify(testStudent.office_clearances)}`);

  // 5. Call the RPC
  console.log(`\nCalling verify_and_sign_clearance...`);
  console.log(`  p_signatory_email: ${sig.email}`);
  console.log(`  p_student_id:      ${testStudent.id}`);
  console.log(`  p_entered_key:     ${TEST_KEY}`);
  console.log(`  p_office_name:     ${sig.office}`);
  console.log(`  p_action:          Cleared`);

  const { data: rpcResult, error: rpcErr } = await supabase.rpc('verify_and_sign_clearance', {
    p_signatory_email: sig.email,
    p_student_id: testStudent.id,
    p_entered_key: TEST_KEY,
    p_office_name: sig.office,
    p_action: 'Cleared'
  });

  if (rpcErr) {
    console.error('\n❌ RPC threw error:', rpcErr.message);
  } else {
    console.log('\nRPC Response:', JSON.stringify(rpcResult, null, 2));
  }

  // 6. Check if student was actually updated in DB
  const { data: studentAfter } = await supabase
    .from('students')
    .select('id, name, office_clearances')
    .eq('id', testStudent.id)
    .single();
  console.log(`\nStudent office_clearances AFTER: ${JSON.stringify(studentAfter?.office_clearances)}`);

  // 7. Restore original key
  const { error: restoreErr } = await supabase
    .from('signatories')
    .update({ secret_key: sig.secret_key })
    .eq('id', sig.id);
  if (restoreErr) {
    console.error('Failed to restore original key:', restoreErr.message);
  } else {
    console.log('\nRestored signatory secret_key to original hash.');
  }
}

run();
