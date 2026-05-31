const fs = require('fs');
const readline = require('readline');
const path = require('path');

async function run() {
  const logPath = 'C:\\Users\\PC 01\\.gemini\\antigravity-ide\\brain\\a09ff48c-4b06-44d9-9560-25f6fed9585c\\.system_generated\\logs\\transcript.jsonl';
  if (!fs.existsSync(logPath)) {
    console.error('Log file does not exist at:', logPath);
    return;
  }
  const fileStream = fs.createReadStream(logPath);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  console.log('Searching transcript for migration outputs...');
  for await (const line of rl) {
    const obj = JSON.parse(line);
    const content = JSON.stringify(obj);
    if (content.includes('Hashing secret_key') || content.includes('Finished migrating') || content.includes('VAL-')) {
      // Print first 500 chars of matching line to see context
      console.log(`Step ${obj.step_index} (${obj.type}): ${content.substring(0, 1200)}...\n`);
    }
  }
}

run();
