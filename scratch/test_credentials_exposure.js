import { createClient } from '@supabase/supabase-js';

const url = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';

const supabase = createClient(url, key);

async function testExposure() {
  console.log('--- TESTING CREDENTIALS EXPOSURE ---');
  
  // Try to select passwords from admin_users
  const { data: admins, error: adminErr } = await supabase.from('admin_users').select('id, email, password, role');
  if (adminErr) {
    console.log('Admin read: BLOCKED (Good)', adminErr.message);
  } else {
    console.log('Admin read: EXPOSED (Vulnerable!)', admins);
  }

  // Try to select passwords from signatories
  const { data: sigs, error: sigErr } = await supabase.from('signatories').select('id, email, password, secret_key');
  if (sigErr) {
    console.log('Signatory read: BLOCKED (Good)', sigErr.message);
  } else {
    console.log('Signatory read: EXPOSED (Vulnerable!)', sigs);
  }
}

testExposure();
