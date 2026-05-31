/**
 * Seed 100 placeholder student accounts for pagination / list testing.
 *
 * Usage (from project root):
 *   node diagnostics/seed_test_students.mjs
 *
 * Login for all test accounts:
 *   ID:    TEST-0001 … TEST-0100
 *   Pass:  Test1234!
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COUNT = 100;
const TEST_PREFIX = 'TEST-';
const PASSWORD = 'Test1234!';

const COURSES = [
  { code: 'BSCS', dept: 'CSD' },
  { code: 'BSIT', dept: 'CSD' },
  { code: 'BSBA', dept: 'BMED' },
  { code: 'BSA', dept: 'AED' },
  { code: 'BSCRIM', dept: 'CCJE' },
  { code: 'BSHM', dept: 'CIHM' },
  { code: 'BSCPE', dept: 'CPED' },
  { code: 'BSED', dept: 'ASTED' },
];

const FIRST_NAMES = [
  'Alex', 'Jordan', 'Casey', 'Riley', 'Morgan', 'Taylor', 'Jamie', 'Quinn',
  'Avery', 'Blake', 'Cameron', 'Drew', 'Emery', 'Finley', 'Harper', 'Indigo',
  'Jesse', 'Kai', 'Logan', 'Marley', 'Noel', 'Parker', 'Reese', 'Skyler',
];

const LAST_NAMES = [
  'Santos', 'Reyes', 'Cruz', 'Garcia', 'Torres', 'Flores', 'Ramos', 'Mendoza',
  'Aquino', 'Bautista', 'Castillo', 'Domingo', 'Evangelista', 'Fernandez', 'Gonzales',
  'Herrera', 'Ignacio', 'Jimenez', 'Lopez', 'Navarro', 'Ocampo', 'Pascual', 'Quintos', 'Rivera',
];

const YEAR_LEVELS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local not found. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  const env = {};
  fs.readFileSync(envPath, 'utf8').split('\n').forEach((line) => {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, '');
  });
  return env;
}

function padId(n) {
  return `${TEST_PREFIX}${String(n).padStart(4, '0')}`;
}

function buildStudent(n, passwordHash) {
  const id = padId(n);
  const firstname = FIRST_NAMES[(n - 1) % FIRST_NAMES.length];
  const lastname = LAST_NAMES[(n - 1) % LAST_NAMES.length];
  const middlename = String.fromCharCode(65 + ((n - 1) % 26));
  const courseInfo = COURSES[(n - 1) % COURSES.length];
  const yearLevel = YEAR_LEVELS[(n - 1) % YEAR_LEVELS.length];
  const signupDate = new Date().toISOString().split('T')[0];
  const exp = new Date();
  exp.setFullYear(exp.getFullYear() + 1);

  return {
    id,
    name: `${firstname} ${middlename} ${lastname}`,
    firstname,
    middlename,
    lastname,
    dob: `200${(n % 6)}-0${(n % 9) + 1}-15`,
    gender: n % 2 === 0 ? 'Male' : 'Female',
    yearLevel,
    course: courseInfo.code,
    dept: courseInfo.dept,
    email: `test${String(n).padStart(4, '0')}@svci-test.local`,
    password: passwordHash,
    signup_date: signupDate,
    expiration_date: exp.toISOString().split('T')[0],
    account_status: 'Active',
    status: 'PENDING',
    office_clearances: {},
  };
}

async function main() {
  const env = loadEnv();
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env.local');

  const supabase = createClient(url, key);
  const passwordHash = bcrypt.hashSync(PASSWORD, 10);

  const ids = Array.from({ length: COUNT }, (_, i) => padId(i + 1));
  const { data: existing, error: fetchErr } = await supabase
    .from('students')
    .select('id')
    .in('id', ids);

  if (fetchErr) throw new Error(`Fetch failed: ${fetchErr.message}`);

  const existingIds = new Set((existing || []).map((s) => s.id));
  const toInsert = [];
  for (let n = 1; n <= COUNT; n++) {
    const id = padId(n);
    if (!existingIds.has(id)) toInsert.push(buildStudent(n, passwordHash));
  }

  if (toInsert.length === 0) {
    console.log(`All ${COUNT} test students (${TEST_PREFIX}0001–${TEST_PREFIX}${String(COUNT).padStart(4, '0')}) already exist.`);
    return;
  }

  const chunkSize = 25;
  let inserted = 0;
  for (let i = 0; i < toInsert.length; i += chunkSize) {
    const chunk = toInsert.slice(i, i + chunkSize);
    const { error } = await supabase.from('students').insert(chunk);
    if (error) throw new Error(`Insert failed at batch ${i / chunkSize + 1}: ${error.message}`);
    inserted += chunk.length;
    console.log(`Inserted ${inserted}/${toInsert.length}…`);
  }

  console.log(`\nDone. Created ${inserted} test student(s).`);
  console.log(`Skipped ${existingIds.size} already existing.`);
  console.log(`Login: ${TEST_PREFIX}0001 / ${PASSWORD}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
