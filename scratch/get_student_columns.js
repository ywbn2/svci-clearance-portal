import { createClient } from '@supabase/supabase-js';

const url = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';

const supabase = createClient(url, key);

async function getStudentColumns() {
  const { data, error } = await supabase.from('students').select('*').limit(1);
  if (error) {
    console.error('Error:', error.message);
  } else if (data && data[0]) {
    console.log('Columns in students table:', Object.keys(data[0]));
  } else {
    console.log('No students found, but query succeeded.');
  }
}

getStudentColumns();
