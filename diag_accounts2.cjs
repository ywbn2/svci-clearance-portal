const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  const { data: v } = await supabase.from('validators').select('*');
  console.log('ALL VALIDATORS:', v);
  const { data: s } = await supabase.from('signatories').select('*');
  console.log('ALL SIGNATORIES:', s);
}
run();
