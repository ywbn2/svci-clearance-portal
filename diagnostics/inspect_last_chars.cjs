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
    if (obj.step_index === 235) {
      const target = obj.tool_calls[0].args.TargetContent;
      console.log('Target length:', target.length);
      console.log('Last 50 chars of target:', JSON.stringify(target.substring(target.length - 50)));
    }
  }
}

test();
