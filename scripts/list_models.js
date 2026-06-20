require('dotenv').config({ path: '.env.local' });

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN || process.env.CLOUDFLARE_AI_TOKEN || process.env.NEXT_PUBLIC_CLOUDFLARE_API_TOKEN;

async function run() {
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/models/search`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${apiToken}`,
    },
  });

  if (!response.ok) {
    console.error("API error:", response.status, await response.text());
    return;
  }

  const data = await response.json();
  const allModels = data.result || [];
  console.log(`Found ${allModels.length} total models.`);
  
  // Filter for vision/multimodal models
  const visionModels = allModels.filter(m => 
    m.name?.toLowerCase().includes('vision') || 
    m.name?.toLowerCase().includes('llava') ||
    m.description?.toLowerCase().includes('image') ||
    (m.properties && m.properties.some(p => p.name === 'image'))
  );

  console.log("\nVision/Multimodal models:");
  console.log(visionModels.map(m => ({ id: m.id, name: m.name, description: m.description })));
}

run();
