const fs = require('fs');
const readline = require('readline');

async function test() {
  const fileStream = fs.createReadStream('C:\\Users\\PC 01\\.gemini\\antigravity-ide\\brain\\a09ff48c-4b06-44d9-9560-25f6fed9585c\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  for await (const line of rl) {
    const obj = JSON.parse(line);
    if (obj.step_index === 18 || obj.step_index === 235) {
      console.log(`=== Step ${obj.step_index} ===`);
      const target = obj.tool_calls[0].args.TargetContent;
      console.log(`Type: ${typeof target}`);
      console.log(`Length: ${target.length}`);
      console.log(`First 5 chars: ${JSON.stringify(target.substring(0, 5))}`);
      console.log(`First char code: ${target.charCodeAt(0)}`);
      console.log(`Last char code: ${target.charCodeAt(target.length - 1)}`);
      
      // Let's see what happens if we clean it
      let cleaned = target;
      if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
        cleaned = cleaned.slice(1, -1);
      }
      cleaned = cleaned.replace(/\\"/g, '"').replace(/\\n/g, '\n');
      console.log(`Cleaned First 5 chars: ${JSON.stringify(cleaned.substring(0, 5))}`);
      console.log(`Cleaned First char code: ${cleaned.charCodeAt(0)}`);
    }
  }
}

test();
