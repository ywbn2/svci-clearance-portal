const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  console.log('Testing signatory sign...');
  const { data, error } = await supabase.rpc('verify_and_sign_clearance', {
    p_signatory_email: 'aed.treasurer@svc.com',
    p_signatory_id: '11641435-88a7-4fe3-9f04-dbe884f0e617',
    p_student_id: '202618',
    p_office_name: 'Department Treasurer',
    p_dept_code: 'AED',
    p_action: 'Cleared'
  });
  console.log('Sign RPC:', data, error);

  const { data: s } = await supabase.from('students').select('id, office_clearances').eq('id', '202618');
  console.log('After Sign:', s[0].office_clearances);
}
run();
