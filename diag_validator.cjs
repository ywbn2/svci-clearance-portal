/**
 * diag_validator.cjs — Diagnostic: check exact DB values and test RPC directly
 * Run: node diag_validator.cjs
 */
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  console.log('\n══════════════════════════════════════════════');
  console.log('  VALIDATOR DIAGNOSTIC');
  console.log('══════════════════════════════════════════════\n');

  // 1. Show ALL validators in DB
  const { data: validators, error: vErr } = await supabase.from('validators').select('*');
  if (vErr) { console.error('Failed to fetch validators:', vErr.message); return; }

  console.log(`Found ${validators.length} validator(s) in DB:\n`);
  validators.forEach(v => {
    console.log(`  ID:     "${v.id}"`);
    console.log(`  Email:  "${v.email}"`);
    console.log(`  Office: "${v.office}"`);
    console.log(`  Role:   "${v.role}"`);
    console.log(`  DeptCode: "${v.dept_code || '(none)'}"`);
    console.log('  ─────────────────────────────────────────');
  });

  // 2. Get a sample student to test the RPC with
  const { data: students } = await supabase.from('students').select('id').limit(1);
  const testStudentId = students?.[0]?.id;
  if (!testStudentId) { console.log('\nNo students found to test RPC with.'); return; }

  // 3. Test the RPC for each validator with their exact DB values
  console.log(`\nTesting RPC with student ID: "${testStudentId}"\n`);
  for (const v of validators) {
    console.log(`Testing validator: ${v.email}`);
    console.log(`  Sending → id="${v.id}", email="${v.email}", office="${v.office}"`);
    const { data, error } = await supabase.rpc('verify_and_validate_single_requirement', {
      p_validator_email: v.email,
      p_validator_id: v.id,
      p_student_id: testStudentId,
      p_office_name: v.office,
      p_action: 'Pending'   // safe no-op (Pending = no real change if already Pending)
    });
    if (error) {
      console.log(`  RPC Error: ${error.message}`);
    } else {
      console.log(`  RPC Result: success=${data?.success}, message="${data?.message}"`);
    }
    console.log('  ─────────────────────────────────────────');
  }
}

run();
