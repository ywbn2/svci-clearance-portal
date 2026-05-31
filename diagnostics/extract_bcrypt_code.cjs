const fs = require('fs');
const readline = require('readline');

async function extract() {
  const fileStream = fs.createReadStream('C:\\Users\\PC 01\\.gemini\\antigravity-ide\\brain\\a09ff48c-4b06-44d9-9560-25f6fed9585c\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const lastWrites = {};

  for await (const line of rl) {
    const obj = JSON.parse(line);
    if (obj.tool_calls) {
      for (const call of obj.tool_calls) {
        if (call.name === 'write_to_file' || call.name === 'replace_file_content' || call.name === 'multi_replace_file_content') {
          const file = call.args.TargetFile;
          if (file && (file.includes('StudentProfilePage.jsx') || file.includes('LoginPage.jsx') || file.includes('SignupPage.jsx') || file.includes('ForgotPasswordPage.jsx') || file.includes('AdminUsersPage.jsx') || file.includes('ValidatorsPage.jsx') || file.includes('SignatoriesPage.jsx') || file.includes('StudentsPage.jsx') || file.includes('supabaseClient.js') || file.includes('package.json'))) {
            if (!lastWrites[file]) lastWrites[file] = [];
            lastWrites[file].push({ step: obj.step_index, call });
          }
        }
      }
    }
  }

  // Print steps for each file so we can see what was written
  for (const file in lastWrites) {
    console.log(`\nFile: ${file}`);
    lastWrites[file].forEach(w => {
      console.log(`  Step ${w.step}: name=${w.call.name}`);
    });
  }
}

extract();
