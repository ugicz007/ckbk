const { instagramDownload } = require("@mrnima/instagram-downloader");

async function test() {
  const url = "https://www.instagram.com/p/C7W2Jv2oQe2/";
  console.log("Downloading from:", url);
  try {
    const result = await instagramDownload(url);
    console.log("Success! Result keys:", Object.keys(result));
    console.log("Result:", JSON.stringify(result, null, 2));
  } catch (err) {
    console.error("Error:", err);
  }
}

test();
