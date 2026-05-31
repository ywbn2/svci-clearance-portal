const fs = require('fs');
const readline = require('readline');

async function findAllEdits() {
  const fileStream = fs.createReadStream('C:\\Users\\PC 01\\.gemini\\antigravity-ide\\brain\\a09ff48c-4b06-44d9-9560-25f6fed9585c\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const edits = [];

  for await (const line of rl) {
    const obj = JSON.parse(line);
    if (obj.tool_calls) {
      for (const call of obj.tool_calls) {
        if (call.name === 'write_to_file' || call.name === 'replace_file_content' || call.name === 'multi_replace_file_content') {
          const file = call.args.TargetFile;
          if (file && file.toLowerCase().includes('src')) {
            edits.push({ step: obj.step_index, file: file.replace(/^"|"$/g, '').trim(), name: call.name });
          }
        }
      }
    }
  }

  console.log('ALL EDITS TO SRC FILES IN LOG:');
  edits.forEach(e => {
    console.log(`  Step ${e.step}: File=${e.file}, Tool=${e.name}`);
  });
}

findAllEdits();
