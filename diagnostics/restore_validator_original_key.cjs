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
  const { error } = await supabase
    .from('validators')
    .update({ secret_key: '$2b$10$UFgMXItq/4Oy65aiwK/Ve.cEuFKiPoZb5jpbY/8qP4gCSchi9C4HW' })
    .eq('email', 'csd.dean@validator.com');
    
  if (error) {
    console.error('Failed to restore validator key:', error.message);
  } else {
    console.log('Successfully restored validator key back to original hash.');
  }
}

run();
