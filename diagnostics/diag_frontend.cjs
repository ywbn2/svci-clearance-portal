const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  const { data: valRes } = await supabase.from('validators').select('*').eq('email', 'aed.treasurer@validator.com').single();
  const currentUser = valRes;
  
  const student = { id: '202618' };
  const action = 'approve';
  const newStatus = action === 'approve' ? 'Approved' : 'Pending';

  const { data, error } = await supabase.rpc('verify_and_validate_single_requirement', {
    p_validator_email: currentUser?.email,
    p_validator_id: currentUser?.id,
    p_student_id: student.id,
    p_office_name: 'Department Treasurer',
    p_action: newStatus
  });
  
  console.log('RPC result:', data, error);
}

run();
