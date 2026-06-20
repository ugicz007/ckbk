const fs = require('fs');

const html = fs.readFileSync('scripts/ig_embed.html', 'utf8');

console.log('Searching for <blockquote...');
const bqIdx = html.indexOf('<blockquote');
if (bqIdx !== -1) {
  console.log('Found <blockquote at', bqIdx);
  console.log(html.substring(bqIdx, bqIdx + 1000));
} else {
  console.log('No <blockquote> found!');
}

console.log('\nSearching for text inside <p> tags...');
const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
let match;
let count = 0;
while ((match = pRegex.exec(html)) !== null && count < 10) {
  console.log(`P Tag ${count + 1}:`, match[1].substring(0, 200));
  count++;
}

console.log('\nSearching for any text related to "C7W2Jv2oQe2"...');
const codeIdx = html.indexOf('C7W2Jv2oQe2');
if (codeIdx !== -1) {
  console.log('Found post code C7W2Jv2oQe2 at', codeIdx);
  console.log(html.substring(codeIdx - 200, codeIdx + 200));
} else {
  console.log('Post code C7W2Jv2oQe2 not found!');
}
