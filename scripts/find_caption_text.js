const fs = require('fs');

const html = fs.readFileSync('scripts/ig_embed.html', 'utf8');

// The json is likely inside one of the <script type="application/json"> tags
const scriptRegex = /<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g;
let match;
let foundData = [];

while ((match = scriptRegex.exec(html)) !== null) {
  try {
    const json = JSON.parse(match[1]);
    foundData.push(json);
  } catch (e) {
    // Ignore invalid JSON
  }
}

console.log('Parsed', foundData.length, 'JSON blocks');

// Let's recursively search the JSON objects for keys like "text", "caption", "body" that contain strings
function searchObj(obj, path = '') {
  if (!obj) return;
  if (typeof obj === 'string') {
    // We are looking for the caption, which is usually a long string with hashtags or recipe instructions
    if (obj.length > 50) {
      console.log(`String found at path: ${path} (length ${obj.length})`);
      console.log(obj.substring(0, 300));
      console.log('-----------------------------------');
    }
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => searchObj(item, `${path}[${idx}]`));
    return;
  }
  if (typeof obj === 'object') {
    Object.keys(obj).forEach(key => {
      searchObj(obj[key], `${path}.${key}`);
    });
  }
}

foundData.forEach((data, idx) => {
  searchObj(data, `Block[${idx}]`);
});
