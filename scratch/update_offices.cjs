const {createClient} = require('@supabase/supabase-js');
const s = createClient('https://bnpbcoergkrlfaatipkm.supabase.co','eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4');

async function run() {
  const mapping = {
    "Dean's Office": 'Department Dean',
    'Dept. Treasurer': 'Department Treasurer',
    'Dept. Governor': 'Department Governor',
    'Dept. Adviser': 'Department Adviser'
  };
  
  for (const [oldOff, newOff] of Object.entries(mapping)) {
    await s.from('signatories').update({office: newOff}).eq('office', oldOff);
    await s.from('requirements').update({office: newOff}).eq('office', oldOff);
    console.log('Updated ' + oldOff + ' to ' + newOff);
  }
}

run();
