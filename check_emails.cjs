const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://bnpbcoergkrlfaatipkm.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  const { data: students, error } = await supabase.from('students').select('id, name, email');
  
  if (error) {
    console.error("Error fetching students:", error);
    return;
  }

  const emailCounts = {};
  students.forEach(student => {
    if (!student.email) return;
    const email = student.email.toLowerCase().trim();
    if (!emailCounts[email]) {
      emailCounts[email] = [];
    }
    emailCounts[email].push(student);
  });

  const duplicateEmails = Object.keys(emailCounts).filter(email => emailCounts[email].length > 1);

  if (duplicateEmails.length === 0) {
    console.log("No duplicate emails found among registered students.");
  } else {
    console.log("Found duplicate emails:");
    duplicateEmails.forEach(email => {
      console.log(`\nEmail: ${email} is shared by ${emailCounts[email].length} students:`);
      emailCounts[email].forEach(student => {
        console.log(`  - ID: ${student.id}, Name: ${student.name}`);
      });
    });
  }
}

run();
