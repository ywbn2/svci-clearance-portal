import { createClient } from '@supabase/supabase-js';

const url = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';

async function main() {
  const supabase = createClient(url, key);

  // Fetch one student record to check column names
  const { data: samples, error: sampleError } = await supabase
    .from('students')
    .select('*')
    .limit(1);

  if (sampleError) {
    console.error('Error fetching sample student:', sampleError.message);
    return;
  }

  if (!samples || samples.length === 0) {
    console.log('No student records found to inspect.');
    return;
  }

  const columns = Object.keys(samples[0]);
  const hasDobColumn = columns.includes('dob');

  console.log(`\n=== DATABASE CHECK ===`);
  console.log(`Does 'dob' column exist in 'students' table? ${hasDobColumn ? 'YES' : 'NO'}`);

  if (hasDobColumn) {
    // Count how many records have a non-null dob value
    const { data: allStudents, error: countError } = await supabase
      .from('students')
      .select('id, dob');

    if (countError) {
      console.error('Error counting records:', countError.message);
      return;
    }

    const totalCount = allStudents.length;
    const nonNullCount = allStudents.filter(s => s.dob !== null && s.dob !== '').length;

    console.log(`Total student records in database: ${totalCount}`);
    console.log(`Student records with Date of Birth set: ${nonNullCount}`);
    console.log(`Student records with Date of Birth as null/empty: ${totalCount - nonNullCount}`);
  }
}

main().catch(err => console.error(err));
