import fs from 'fs';

const content = fs.readFileSync('src/pages/student/StudentProfilePage.jsx', 'utf8');
const lines = content.split('\n');

lines.forEach((line, i) => {
  if (line.includes('handleChangePassword')) {
    console.log(`${i + 1}: ${line}`);
  }
});
