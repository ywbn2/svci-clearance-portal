const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  console.log('Subscribing to realtime updates on students...');
  const channel = supabase.channel('rt-test')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'students' }, payload => {
      console.log('\n--- REALTIME PAYLOAD RECEIVED ---');
      console.log(JSON.stringify(payload.new, null, 2));
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        console.log('Triggering RPC update...');
        await supabase.rpc('verify_and_validate_single_requirement', {
          p_validator_email: 'aed.treasurer@validator.com',
          p_validator_id: 'VAL-BD5C2D99',
          p_student_id: '202618',
          p_office_name: 'Department Treasurer',
          p_action: 'Approved'
        });
      }
    });

  setTimeout(() => {
    console.log('Timeout. Exiting.');
    process.exit(0);
  }, 10000);
}

run();
