const fs = require('fs');

// Simple env file parser
const envContent = fs.readFileSync('.env.local', 'utf8');
const apifyTokenMatch = envContent.match(/APIFY_API_TOKEN=([^\r\n]+)/);
const apifyToken = apifyTokenMatch ? apifyTokenMatch[1] : null;

if (!apifyToken) {
  console.error('APIFY_API_TOKEN not found in .env.local');
  process.exit(1);
}

console.log('Using APIFY_API_TOKEN:', apifyToken);

async function testApify() {
  const url = 'https://www.instagram.com/p/C7W2Jv2oQe2/';
  console.log('Calling Apify elis/instagram-downloader-api for URL:', url);
  try {
    const apifyRes = await fetch(
      `https://api.apify.com/v2/acts/elis~instagram-downloader-api/run-sync-get-dataset-items?token=${apifyToken}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url: [url],
        }),
      }
    );

    console.log('Response status:', apifyRes.status);
    if (!apifyRes.ok) {
      const errorText = await apifyRes.text();
      console.error('Apify failed:', errorText);
      return;
    }

    const items = await apifyRes.json();
    console.log('Received items count:', items.length);
    if (items.length > 0) {
      console.log('First item:', JSON.stringify(items[0], null, 2));
      const caption = items[0].caption || items[0].text || '';
      console.log('Caption length:', caption.length);
      console.log('Caption content (first 300 chars):');
      console.log(caption.substring(0, 300));
    } else {
      console.log('No items returned');
    }
  } catch (e) {
    console.error('Fetch error:', e);
  }
}

testApify();
