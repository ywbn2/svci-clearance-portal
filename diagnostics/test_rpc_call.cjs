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
  console.log('Querying routine definition...');
  // We can query using the REST API if we query information_schema, but direct SELECT on information_schema might be restricted by RLS or API configuration. Let's try.
  // Wait, let's execute a query using a standard call or see if we can read it.
  // Alternatively, we can try to fetch from pg_proc.
  const { data, error } = await supabase
    .from('validators') // some dummy table to see if we can do anything, but let's query pg_proc via RPC if possible? No, we don't have SQL RPC.
    .select('*')
    .limit(1);

  // Let's write a script that tries to call the RPC with wrong credentials to see what happens.
  // Actually, wait! The Supabase client can execute raw SQL if we have a postgres connection, but we don't.
  // Wait, can we call the RPC with all parameters and see the error?
  // Let's test calling `verify_and_validate_single_requirement` with correct details and entered key.
  console.log('Calling RPC with test inputs...');
  const { data: res, error: err } = await supabase.rpc('verify_and_validate_single_requirement', {
    p_validator_email: 'csd.dean@validator.com',
    p_validator_id: 'VAL-651A209B',
    p_student_id: '202612',
    p_entered_key: 'csd.dean', // what was the original secret key? Let's check.
    p_office_name: 'Department Dean',
    p_action: 'Approved'
  });
  console.log('RPC Result:', res, err);
}

run();
