const fs = require('fs');
const readline = require('readline');

async function inspect() {
  const fileStream = fs.createReadStream('C:\\Users\\PC 01\\.gemini\\antigravity-ide\\brain\\a09ff48c-4b06-44d9-9560-25f6fed9585c\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const stepsToPrint = [18, 199, 207, 211, 217, 231, 235, 241, 247, 251, 255, 332, 336, 342, 459];

  for await (const line of rl) {
    const obj = JSON.parse(line);
    if (stepsToPrint.includes(obj.step_index)) {
      console.log(`\n=== STEP ${obj.step_index} (${obj.type}) ===`);
      if (obj.tool_calls) {
        for (const call of obj.tool_calls) {
          console.log(`Tool: ${call.name}`);
          console.log(`TargetFile: ${call.args.TargetFile}`);
          if (call.args.TargetContent) console.log(`TargetContent: \n${call.args.TargetContent}\n`);
          if (call.args.ReplacementContent) console.log(`ReplacementContent: \n${call.args.ReplacementContent}\n`);
          if (call.args.CodeContent) console.log(`CodeContent (first 200 chars): \n${call.args.CodeContent.substring(0, 200)}...\n`);
        }
      }
      console.log('====================================\n');
    }
  }
}

inspect();
