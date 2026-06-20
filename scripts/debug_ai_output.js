/**
 * Debug script: calls the deployed AI assistant endpoint and prints raw response
 */
const BASE_URL = "https://ckbk.jindrich-augusta.workers.dev";

async function debugAI() {
  console.log("Sending request to deployed AI assistant...\n");

  try {
    const res = await fetch(`${BASE_URL}/api/recipes/ai-assistant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "cottage, tvaroh, máslo",
        currentIngredients: [],
        existingRecipe: null
      })
    });

    console.log("HTTP Status:", res.status);
    const raw = await res.text();
    console.log("\n--- RAW RESPONSE BODY ---");
    console.log(raw);
    console.log("--- END OF BODY ---\n");

    try {
      const parsed = JSON.parse(raw);
      if (parsed.rawOutput !== undefined) {
        console.log("rawOutput value:", JSON.stringify(parsed.rawOutput, null, 2));
      }
    } catch (e) {
      console.log("(Could not parse as JSON)");
    }

  } catch (err) {
    console.error("Fetch error:", err.message);
  }
}

debugAI();
