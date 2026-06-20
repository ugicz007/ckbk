const fs = require('fs');

// Simple env loader
const envContent = fs.readFileSync('.env.local', 'utf8');
const accountIdMatch = envContent.match(/CLOUDFLARE_ACCOUNT_ID=([^\r\n]+)/);
const apiTokenMatch = envContent.match(/CLOUDFLARE_AI_TOKEN=([^\r\n]+)/);

process.env.CLOUDFLARE_ACCOUNT_ID = accountIdMatch ? accountIdMatch[1].trim() : '';
process.env.CLOUDFLARE_AI_TOKEN = apiTokenMatch ? apiTokenMatch[1].trim() : '';

console.log('CLOUDFLARE_ACCOUNT_ID:', process.env.CLOUDFLARE_ACCOUNT_ID);
console.log('CLOUDFLARE_AI_TOKEN loaded:', !!process.env.CLOUDFLARE_AI_TOKEN);

async function testAI() {
  console.log('Testing Cloudflare Workers AI locally via direct fetch...');
  const model = '@cf/meta/llama-3.1-8b-instruct';
  const url = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`;
  
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.CLOUDFLARE_AI_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        prompt: "Translate 'Hello, world! I am cooking pasta today.' to Czech. Return only the translation."
      })
    });
    
    console.log('Status:', res.status);
    const json = await res.json();
    console.log('AI Response:', JSON.stringify(json, null, 2));
  } catch (err) {
    console.error('AI Test Failed:', err);
  }
}

testAI();
