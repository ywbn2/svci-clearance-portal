const { createClient } = require('@supabase/supabase-js');

// Using the keys from diag_db.cjs which should be anon keys
const SUPABASE_URL = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  const trimmedId = '202699';
  const emailToUse = 'djaeven.diva@gmail.com';
  
  const { data, error } = await supabase
    .from('students')
    .select('id, email, signup_date')
    .or(`id.eq.${trimmedId},email.eq.${emailToUse}`);

  console.log("Data:", data);
  console.log("Error:", error);
}

run();
