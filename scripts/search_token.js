const fs = require('fs');
const path = require('path');

function searchDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      if (file !== 'node_modules' && file !== '.next' && file !== '.git' && file !== '.open-next') {
        searchDir(fullPath);
      }
    } else {
      if (file.includes('env') || file.includes('var') || file.includes('config')) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (content.includes('CLOUDFLARE_API_TOKEN')) {
          console.log(`Found CLOUDFLARE_API_TOKEN in: ${fullPath}`);
          // Print the line containing it
          const lines = content.split('\n');
          for (const line of lines) {
            if (line.includes('CLOUDFLARE_API_TOKEN')) {
              console.log('Line:', line.trim().substring(0, 30) + '...');
            }
          }
        }
      }
    }
  }
}

searchDir('.');
