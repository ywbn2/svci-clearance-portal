const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

// Read env values
const envContent = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8');
let url = 'https://bnpbcoergkrlfaatipkm.supabase.co';
let key = '';

envContent.split('\n').forEach(line => {
  if (line.includes('VITE_SUPABASE_URL=')) url = line.split('=')[1].trim().replace(/['"]/g, '');
  if (line.includes('VITE_SUPABASE_ANON_KEY=')) key = line.split('=')[1].trim().replace(/['"]/g, '');
});

const supabase = createClient(url, key);

const isBcrypt = (str) => {
  if (typeof str !== 'string') return false;
  return (str.startsWith('$2a$') || str.startsWith('$2b$') || str.startsWith('$2y$')) && str.length === 60;
};

async function migrateTable(tableName, hasSecretKey = false) {
  console.log(`\nMigrating table: ${tableName}...`);
  const { data: rows, error: fetchErr } = await supabase.from(tableName).select('*');
  
  if (fetchErr) {
    console.error(`Error fetching ${tableName}:`, fetchErr.message);
    return;
  }
  
  console.log(`Found ${rows.length} row(s) in ${tableName}.`);
  let updatedCount = 0;
  
  for (const row of rows) {
    let needsUpdate = false;
    const updatePayload = {};
    
    // Hash password if present and not already hashed
    if (row.password) {
      if (!isBcrypt(row.password)) {
        console.log(`Hashing password for: ${row.email || row.id}`);
        updatePayload.password = bcrypt.hashSync(row.password, 10);
        needsUpdate = true;
      } else {
        console.log(`Password for: ${row.email || row.id} is already hashed.`);
      }
    }
    
    // Hash secret key if present and not already hashed
    if (hasSecretKey && row.secret_key) {
      if (!isBcrypt(row.secret_key)) {
        console.log(`Hashing secret_key for: ${row.email || row.id}`);
        updatePayload.secret_key = bcrypt.hashSync(row.secret_key, 10);
        needsUpdate = true;
      } else {
        console.log(`secret_key for: ${row.email || row.id} is already hashed.`);
      }
    }
    
    if (needsUpdate) {
      const { error: updateErr } = await supabase
        .from(tableName)
        .update(updatePayload)
        .eq('id', row.id);
        
      if (updateErr) {
        console.error(`Failed to update row with ID ${row.id}:`, updateErr.message);
      } else {
        updatedCount++;
      }
    }
  }
  
  console.log(`Finished migrating ${tableName}. Updated ${updatedCount} row(s).`);
}

async function run() {
  try {
    await migrateTable('admin_users');
    await migrateTable('validators', true);
    await migrateTable('signatories', true);
    await migrateTable('students');
    console.log('\nMigration complete!');
  } catch (e) {
    console.error('Migration crashed:', e);
  }
}

run();
