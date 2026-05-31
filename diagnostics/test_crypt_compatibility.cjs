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

async function testWithHash(hashType, hashValue, plainKey) {
  console.log(`\n--- Testing with ${hashType} hash: ${hashValue} ---`);
  
  // Update validator key in DB
  const { error: updateErr } = await supabase
    .from('validators')
    .update({ secret_key: hashValue })
    .eq('email', 'csd.dean@validator.com');
    
  if (updateErr) {
    console.error(`Failed to update validator key in DB:`, updateErr.message);
    return;
  }
  console.log(`Updated validator csd.dean@validator.com secret_key to ${hashType} hash.`);

  // Get a test student ID
  const { data: students } = await supabase.from('students').select('id').limit(1);
  const testStudentId = students?.[0]?.id;
  if (!testStudentId) {
    console.error('No students found to test RPC with.');
    return;
  }

  // Call the RPC
  console.log(`Calling RPC verify_and_validate_single_requirement with entered_key="${plainKey}"...`);
  const { data, error } = await supabase.rpc('verify_and_validate_single_requirement', {
    p_validator_email: 'csd.dean@validator.com',
    p_validator_id: 'VAL-651A209B',
    p_student_id: testStudentId,
    p_office_name: 'Department Dean',
    p_entered_key: plainKey,
    p_action: 'Pending'
  });
  
  if (error) {
    console.error('RPC Error:', error.message);
  } else {
    console.log('RPC Result:', data);
  }
}

async function run() {
  const plainKey = 'testkey123';
  
  // Generate $2a$ hash
  // By default, older bcryptjs outputs $2a$, but let's make sure by replacing if needed or checking
  let hash2a = bcrypt.hashSync(plainKey, 10);
  if (hash2a.startsWith('$2b$')) {
    hash2a = hash2a.replace('$2b$', '$2a$');
  }
  
  // Generate $2b$ hash
  let hash2b = bcrypt.hashSync(plainKey, 10);
  if (hash2b.startsWith('$2a$')) {
    hash2b = hash2b.replace('$2a$', '$2b$');
  }
  
  await testWithHash('$2a$', hash2a, plainKey);
  await testWithHash('$2b$', hash2b, plainKey);
}

run();
