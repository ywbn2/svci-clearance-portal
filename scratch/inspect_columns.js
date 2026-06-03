import { createClient } from '@supabase/supabase-js';

const url = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';

const supabase = createClient(url, key);

async function inspectOtherTables() {
  const { data: admins } = await supabase.from('admin_users').select('*').limit(1);
  if (admins && admins[0]) console.log('admin_users:', Object.keys(admins[0]));
  
  const { data: sigs } = await supabase.from('signatories').select('*').limit(1);
  if (sigs && sigs[0]) console.log('signatories:', Object.keys(sigs[0]));
  
  const { data: vals } = await supabase.from('validators').select('*').limit(1);
  if (vals && vals[0]) console.log('validators:', Object.keys(vals[0]));
}

inspectOtherTables();
