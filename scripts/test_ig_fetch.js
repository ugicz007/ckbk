const url = 'https://vxinstagram.com/reel/C7W2Jv2oQe2/';

async function testFetch() {
  console.log('Fetching', url);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      }
    });
    console.log('Status:', res.status);
    const text = await res.text();
    console.log('Length of response:', text.length);
    console.log('First 2000 chars of response:');
    console.log(text.substring(0, 2000));
  } catch (e) {
    console.error('Fetch error:', e);
  }
}

testFetch();
