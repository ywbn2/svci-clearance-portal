const fs = require('fs');
const path = require('path');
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

async function run() {
  console.log('Fetching validators...');
  const { data: validators, error } = await supabase.from('validators').select('*');
  if (error) {
    console.error('Error fetching validators:', error);
    return;
  }
  console.log('Validators:');
  validators.forEach(v => {
    console.log(`ID: ${v.id}`);
    console.log(`Email: ${v.email}`);
    console.log(`Office: ${v.office}`);
    console.log(`Secret Key Hash: ${v.secret_key}`);
    console.log(`Role: ${v.role}`);
    console.log('-------------------');
  });
}

run();
