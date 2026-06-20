const igDirect = require("instagram-url-direct");

async function test() {
  const url = "https://www.instagram.com/reel/C7W2Jv2oQe2/";
  console.log("instagram-url-direct exports:", Object.keys(igDirect));
  console.log("instagram-url-direct value:", igDirect);
  try {
    let result;
    if (typeof igDirect === "function") {
      result = await igDirect(url);
    } else if (igDirect.instagramGetUrl) {
      result = await igDirect.instagramGetUrl(url);
    } else if (typeof igDirect.default === "function") {
      result = await igDirect.default(url);
    } else {
      // maybe call it directly as function
      result = await igDirect(url);
    }
    console.log("Result:", JSON.stringify(result, null, 2));
  } catch (err) {
    console.error("Error:", err);
  }
}

test();
