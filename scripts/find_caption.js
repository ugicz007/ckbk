const fs = require('fs');

async function testFetch() {
  const url = 'https://www.instagram.com/p/C7W2Jv2oQe2/embed/captioned/';
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });
    const text = await res.text();
    fs.writeFileSync('scripts/ig_embed.html', text);
    console.log('Saved HTML to scripts/ig_embed.html');
    
    // Let's search for script tags containing JSON
    // Instagram data is usually in a script tag with "window.__additionalDataLoaded" or similar
    const matches = text.match(/<script[^>]*>([\s\S]*?)<\/script>/gi);
    console.log('Found', matches ? matches.length : 0, 'script tags');
    
    if (matches) {
      matches.forEach((m, idx) => {
        if (m.includes('caption') || m.includes('shortcode') || m.includes('GraphImage') || m.includes('display_url')) {
          console.log(`Script ${idx} looks promising! Length: ${m.length}`);
          fs.writeFileSync(`scripts/promising_script_${idx}.js`, m);
          // Let's print a small slice
          console.log(m.substring(0, 500));
        }
      });
    }

    // Let's look for common text elements
    // E.g., does it contain "caption" in plain text?
    const capIdx = text.toLowerCase().indexOf('caption');
    if (capIdx !== -1) {
      console.log('Found "caption" in text at', capIdx);
      console.log(text.substring(capIdx - 50, capIdx + 150));
    }
  } catch (e) {
    console.error(e);
  }
}

testFetch();
