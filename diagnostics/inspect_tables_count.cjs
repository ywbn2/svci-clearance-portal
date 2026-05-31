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

async function checkCount(tableName) {
  const { count, error } = await supabase
    .from(tableName)
    .select('*', { count: 'exact', head: true });
  if (error) {
    console.log(`Table "${tableName}": Error -> ${error.message}`);
  } else {
    console.log(`Table "${tableName}": Count -> ${count}`);
  }
}

async function run() {
  const tables = [
    'students',
    'validators',
    'signatories',
    'departments',
    'courses',
    'department_courses',
    'requirements',
    'eligible_students',
    'admin_users',
    'app_settings'
  ];
  for (const table of tables) {
    await checkCount(table);
  }
}

run();
