const fs = require('fs');
const readline = require('readline');

async function debug() {
  const fileStream = fs.createReadStream('C:\\Users\\PC 01\\.gemini\\antigravity-ide\\brain\\a09ff48c-4b06-44d9-9560-25f6fed9585c\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const failedSteps = [199, 217, 231, 235, 251, 255, 336];
  const stepsData = {};

  for await (const line of rl) {
    const obj = JSON.parse(line);
    if (obj.tool_calls) {
      for (const call of obj.tool_calls) {
        if (failedSteps.includes(obj.step_index)) {
          stepsData[obj.step_index] = call;
        }
      }
    }
  }

  for (const step of failedSteps) {
    const call = stepsData[step];
    if (!call) continue;
    let file = call.args.TargetFile.replace(/^"|"$/g, '').trim();
    let target = call.args.TargetContent;
    if (typeof target === 'string' && target.startsWith('"') && target.endsWith('"')) {
      try { target = JSON.parse(target); } catch(e) { target = target.replace(/^"|"$/g, ''); }
    }
    if (typeof target === 'string') target = target.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\r\n/g, '\n');

    console.log(`\n=== STEP ${step} for ${file} ===`);
    console.log(`Expected Target (trimmed first 100 chars):\n${target.substring(0, 200)}...\n`);
    
    if (fs.existsSync(file)) {
      const content = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
      console.log(`File Content contains trimmed target? ${content.includes(target.trim())}`);
      // Find a line that matches the first line of the target
      const firstLine = target.split('\n')[0].trim();
      const lines = content.split('\n');
      console.log(`Target first line: "${firstLine}"`);
      const matches = [];
      lines.forEach((l, idx) => {
        if (l.trim().includes(firstLine)) matches.push(idx + 1);
      });
      console.log(`First line matches at line numbers: ${matches.join(', ')}`);
      if (matches.length > 0) {
        const lineNum = matches[0];
        console.log(`File lines around line ${lineNum}:`);
        console.log(lines.slice(Math.max(0, lineNum - 5), Math.min(lines.length, lineNum + 5)).join('\n'));
      }
    } else {
      console.log('File does not exist!');
    }
  }
}

debug();
