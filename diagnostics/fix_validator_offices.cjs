/**
 * fix_validator_offices.cjs
 * ─────────────────────────────────────────────────────────────────────────────
 * One-time patch: migrates old dept-scoped office names to the new canonical
 * names used throughout the system.
 *
 * OLD → NEW:
 *   "Dean's Office"    → "Department Dean"
 *   "Dept. Treasurer"  → "Department Treasurer"
 *   "Dept. Governor"   → "Department Governor"
 *   "Dept. Adviser"    → "Department Adviser"
 *
 * Applies to both: validators table and signatories table
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Mapping: old office name → new canonical name
const OFFICE_MIGRATION_MAP = {
  "Dean's Office":   'Department Dean',
  'Dept. Treasurer': 'Department Treasurer',
  'Dept. Governor':  'Department Governor',
  'Dept. Adviser':   'Department Adviser',
};

const OLD_NAMES = Object.keys(OFFICE_MIGRATION_MAP);

async function patchTable(tableName) {
  console.log(`\n📋 Checking "${tableName}" table...`);

  // Fetch all records that have one of the old office names
  const { data, error } = await supabase
    .from(tableName)
    .select('id, email, office, role')
    .in('office', OLD_NAMES);

  if (error) {
    console.error(`  ❌ Failed to fetch from ${tableName}:`, error.message);
    return;
  }

  if (!data || data.length === 0) {
    console.log(`  ✅ No stale records found. Nothing to fix.`);
    return;
  }

  console.log(`  ⚠️  Found ${data.length} record(s) with old office names:`);
  data.forEach(r => {
    const newName = OFFICE_MIGRATION_MAP[r.office];
    console.log(`     • [${r.id}] ${r.email || '(no email)'} | "${r.office}" → "${newName}"`);
  });

  // Apply updates one by one so we get clear per-record feedback
  let successCount = 0;
  let failCount = 0;

  for (const record of data) {
    const newOffice = OFFICE_MIGRATION_MAP[record.office];
    const { error: updateError } = await supabase
      .from(tableName)
      .update({ office: newOffice })
      .eq('id', record.id);

    if (updateError) {
      console.error(`     ❌ Failed to update [${record.id}]: ${updateError.message}`);
      failCount++;
    } else {
      console.log(`     ✅ Fixed [${record.id}]: "${record.office}" → "${newOffice}"`);
      successCount++;
    }
  }

  console.log(`\n  Summary for "${tableName}": ${successCount} fixed, ${failCount} failed.`);
}

async function runPatch() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  SVCI Clearance Portal — Validator Office Name Patch');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('Migrating old dept-scoped office names to canonical names...');

  await patchTable('validators');
  await patchTable('signatories');

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('  Patch complete! You can safely delete this script now.');
  console.log('═══════════════════════════════════════════════════════════\n');
}

runPatch();
