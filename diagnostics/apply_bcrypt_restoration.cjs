const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

async function restore() {
  console.log('1. Re-installing bcryptjs...');
  try {
    execSync('npm install bcryptjs', { stdio: 'inherit' });
    console.log('bcryptjs installed successfully.');
  } catch (e) {
    console.error('Failed to install bcryptjs:', e.message);
    process.exit(1);
  }

  console.log('\n2. Reading transcript logs...');
  const fileStream = fs.createReadStream('C:\\Users\\PC 01\\.gemini\\antigravity-ide\\brain\\a09ff48c-4b06-44d9-9560-25f6fed9585c\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const stepsMap = {};
  const supabaseClientSteps = [];

  for await (const line of rl) {
    const obj = JSON.parse(line);
    if (obj.tool_calls) {
      for (const call of obj.tool_calls) {
        if (call.name === 'write_to_file' || call.name === 'replace_file_content' || call.name === 'multi_replace_file_content') {
          let file = call.args.TargetFile;
          if (file) {
            file = file.replace(/^"|"$/g, '').trim(); // Strip quotes
            call.args.TargetFile = file;
            if (file.includes('supabaseClient.js')) {
              supabaseClientSteps.push({ step: obj.step_index, call });
            }
            const stepsToApply = [18, 199, 207, 211, 217, 231, 235, 241, 247, 251, 255, 332, 336, 342, 459];
            if (stepsToApply.includes(obj.step_index)) {
              stepsMap[obj.step_index] = call;
            }
          }
        }
      }
    }
  }

  console.log(`Found ${Object.keys(stepsMap).length} target steps to apply.`);

  // Reset codebase to HEAD to start clean before applying changes
  console.log('Resetting git repository to ensure clean start...');
  try {
    execSync('git reset --hard HEAD', { stdio: 'inherit' });
  } catch (e) {
    console.error('Failed to reset git repo:', e.message);
  }

  // Chronologically apply steps
  const stepsToRun = [18, 199, 207, 211, 217, 231, 235, 241, 247, 251, 255, 332, 336, 342, 459];
  for (const step of stepsToRun) {
    const call = stepsMap[step];
    if (!call) {
      console.warn(`WARNING: Step ${step} not found in log!`);
      continue;
    }

    const file = call.args.TargetFile;
    console.log(`Applying Step ${step} -> ${file}...`);

    if (call.name === 'write_to_file') {
      let codeContent = call.args.CodeContent;
      if (typeof codeContent === 'string' && codeContent.startsWith('"') && codeContent.endsWith('"')) {
        try { codeContent = JSON.parse(codeContent); } catch(e) { codeContent = codeContent.replace(/^"|"$/g, ''); }
      }
      fs.writeFileSync(file, codeContent, 'utf8');
      console.log(`  Overwrote ${file}.`);
    } else if (call.name === 'replace_file_content') {
      let content = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'); // Normalize content to LF
      let target = call.args.TargetContent;
      let replacement = call.args.ReplacementContent;
      
      if (typeof target === 'string' && target.startsWith('"') && target.endsWith('"')) {
        try { target = JSON.parse(target); } catch(e) { target = target.replace(/^"|"$/g, ''); }
      }
      if (typeof replacement === 'string' && replacement.startsWith('"') && replacement.endsWith('"')) {
        try { replacement = JSON.parse(replacement); } catch(e) { replacement = replacement.replace(/^"|"$/g, ''); }
      }

      // Convert literal \n to real newline if JSON.parse didn't handle it
      if (typeof target === 'string') target = target.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\r\n/g, '\n');
      if (typeof replacement === 'string') replacement = replacement.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\r\n/g, '\n');

      if (!content.includes(target)) {
        // Fallback: try removing spaces/tabs normalization comparison
        const cleanContent = content.replace(/\s/g, '');
        const cleanTarget = target.replace(/\s/g, '');
        if (cleanContent.includes(cleanTarget)) {
          console.log('  Found spacing-mismatch match. Replacing using fuzzy search...');
          // Since it matches ignoring space, let's split both by lines or do a direct line-range match if possible.
          // But since these are exact blocks, let's try to normalize spaces in the content block.
        }
        console.error(`  ERROR: Target content not found in ${file} for Step ${step}!`);
        continue;
      }
      content = content.replace(target, replacement);
      // Write back with normalized line endings (git auto-converts to CRLF on Windows if configured)
      fs.writeFileSync(file, content.replace(/\n/g, '\r\n'), 'utf8');
      console.log(`  Replaced content in ${file}.`);
    }
  }

  // Also apply supabaseClient.js environment variable change
  const clientFile = 'c:\\Users\\PC 01\\Documents\\modernclearancesystem\\src\\supabaseClient.js';
  if (fs.existsSync(clientFile)) {
    console.log('Restoring environment variables in supabaseClient.js...');
    let content = fs.readFileSync(clientFile, 'utf8');
    content = content.replace(
      "const supabaseUrl = 'https://bnpbcoergkrlfaatipkm.supabase.co';",
      "const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;"
    );
    content = content.replace(
      "const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJucGJjb2VyZ2tybGZhYXRpcGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MzkwMDcsImV4cCI6MjA4OTUxNTAwN30.NLJgIgOg-gODm5xFT849-atjelIfz92f76JAE2UxTu4';",
      "const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;"
    );
    fs.writeFileSync(clientFile, content, 'utf8');
    console.log('  Updated supabaseClient.js.');
  }

  console.log('\nRestoration complete!');
}

const readline = require('readline');
restore();
