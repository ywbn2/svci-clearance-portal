const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(file));
    } else if (file.endsWith('.jsx')) {
      results.push(file);
    }
  });
  return results;
}

const files = walk('src/pages');

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');

  // Remove unused react-router-dom imports
  content = content.replace(/import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]react-router-dom['"];/g, (match, imports) => {
    let cleanImports = imports.split(',').map(i => i.trim()).filter(i => {
      const regex = new RegExp('\\\\b' + i + '\\\\b', 'g');
      const matches = content.match(regex);
      return matches && matches.length > 1; 
    });
    if (cleanImports.length > 0) return 'import { ' + cleanImports.join(', ') + ' } from "react-router-dom";';
    return '';
  });

  // Remove helpers
  content = content.replace(/import\s*\{\s*computeExpirationDate\s*,\s*getRemainingDays\s*\}\s*from\s*['"][^'"]+['"];/g, '');
  content = content.replace(/import\s*\{\s*getAccountStatus\s*,\s*getRemainingDays\s*\}\s*from\s*['"][^'"]+['"];/g, '');

  fs.writeFileSync(file, content);
});

console.log('Fixed router and helper imports.');
