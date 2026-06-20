const SnapInsta = require("snapinsta");
const axios = require("axios");
const qs = require("qs");

async function test() {
  const url = "https://www.instagram.com/p/C7W2Jv2oQe2/";
  try {
    console.log("Getting token from snapins.ai...");
    const token = await SnapInsta._getToken();
    console.log("Token:", token);
    
    if (token) {
      console.log("Getting variables from action2.php...");
      const response = await axios.post(
        'https://snapins.ai/action2.php',
        qs.stringify({
          url: url,
          token: token
        }),
        {
          headers: {
            'Referer': 'https://snapins.ai/',
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );
      console.log("Raw Response (first 1000 chars):", response.data.substring(0, 1000));
      const vars = SnapInsta._extractVariables(response.data);
      console.log("Extracted variables:", vars);
    }
  } catch (err) {
    console.error("Error:", err);
  }
}

test();
