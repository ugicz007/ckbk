async function testCobalt() {
  const url = 'https://api.cobalt.tools/api/json';
  const payload = {
    url: 'https://www.instagram.com/p/C7W2Jv2oQe2/',
    vQuality: '720',
    filenamePattern: 'basic',
    isAudioOnly: false,
    disableMetadata: false
  };
  
  console.log('Sending payload to Cobalt:', payload);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      body: JSON.stringify(payload)
    });
    console.log('Status:', res.status);
    const json = await res.json();
    console.log('JSON response:', JSON.stringify(json, null, 2));
  } catch (e) {
    console.error('Error:', e);
  }
}

testCobalt();
