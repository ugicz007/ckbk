async function testOembed() {
  const url = 'https://api.instagram.com/oembed/?url=https://www.instagram.com/p/C7W2Jv2oQe2/';
  console.log('Fetching', url);
  try {
    const res = await fetch(url);
    console.log('Status:', res.status);
    const text = await res.text();
    console.log('Response (first 2000 chars):');
    console.log(text.substring(0, 2000));
  } catch (e) {
    console.error('Error:', e);
  }
}

testOembed();
