const fs = require('fs');
const readline = require('readline');

async function inspectStep247() {
  const fileStream = fs.createReadStream('C:\\Users\\PC 01\\.gemini\\antigravity-ide\\brain\\a09ff48c-4b06-44d9-9560-25f6fed9585c\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  for await (const line of rl) {
    const obj = JSON.parse(line);
    if (obj.step_index === 247) {
      console.log(JSON.stringify(obj.tool_calls[0], null, 2));
    }
  }
}

inspectStep247();
