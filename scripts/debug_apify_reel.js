/**
 * Debug: check what Apify returns for the given Instagram reel
 * Usage: node scripts/debug_apify_reel.js (requires APIFY_API_TOKEN in .env.local)
 */
const fs = require("fs");
const path = require("path");

const envPath = path.join(__dirname, "..", ".env.local");
const envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const apifyTokenMatch = envContent.match(/APIFY_API_TOKEN=([^\r\n]+)/);
const APIFY_TOKEN = apifyTokenMatch ? apifyTokenMatch[1].trim() : process.env.APIFY_API_TOKEN;

if (!APIFY_TOKEN) {
  console.error("APIFY_API_TOKEN not found in .env.local or environment");
  process.exit(1);
}

const REEL_URL = "https://www.instagram.com/reels/DYio-GBT8Do/";

async function test() {
  console.log("Testing elis/instagram-downloader-api...\n");
  const res = await fetch(
    `https://api.apify.com/v2/acts/elis~instagram-downloader-api/run-sync-get-dataset-items?token=${APIFY_TOKEN}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: [REEL_URL] }),
    }
  );
  console.log("Status:", res.status);
  const data = await res.json();
  console.log("\n--- elis/instagram-downloader-api RESULT ---");
  console.log(JSON.stringify(data, null, 2));

  console.log("\n\nTesting apify/instagram-scraper...\n");
  const res2 = await fetch(
    `https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items?token=${APIFY_TOKEN}&timeout=60`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        directUrls: [REEL_URL],
        resultsType: "posts",
        resultsLimit: 1,
      }),
    }
  );
  console.log("Status:", res2.status);
  const data2 = await res2.json();
  console.log("\n--- apify/instagram-scraper RESULT (keys only) ---");
  if (Array.isArray(data2) && data2[0]) {
    console.log("Keys:", Object.keys(data2[0]));
    console.log("caption:", data2[0].caption);
    console.log("alt:", data2[0].alt);
    console.log("locationName:", data2[0].locationName);
    console.log("displayUrl:", data2[0].displayUrl);
    console.log("videoUrl:", data2[0].videoUrl);
  } else {
    console.log(JSON.stringify(data2, null, 2).substring(0, 1000));
  }
}

test().catch(console.error);
