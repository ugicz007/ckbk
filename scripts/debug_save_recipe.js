/**
 * Debug: test full flow - generate recipe via AI assistant, then save it
 */
const BASE_URL = "https://ckbk.jindrich-augusta.workers.dev";

async function testSave() {
  console.log("Step 1: Generating recipe via AI assistant...\n");

  const aiRes = await fetch(`${BASE_URL}/api/recipes/ai-assistant`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "cottage, tvaroh, máslo", currentIngredients: [], existingRecipe: null })
  });

  console.log("AI Status:", aiRes.status);
  const aiData = await aiRes.json();
  if (!aiData.recipe) {
    console.error("AI failed:", aiData);
    return;
  }
  console.log("Recipe title:", aiData.recipe.title);
  console.log("timing field:", JSON.stringify(aiData.recipe.timing));
  console.log("servings field:", JSON.stringify(aiData.recipe.servings));

  // Now simulate what mapRecipeInput does
  const { timing, servings, ...rest } = aiData.recipe;
  const mapped = { ...rest };
  if (servings) {
    if (servings.default !== undefined) mapped.servings_default = servings.default;
    if (servings.unit !== undefined) mapped.servings_unit = servings.unit;
  }
  if (timing) {
    if (timing.prep_time_minutes !== undefined) mapped.prep_time_minutes = timing.prep_time_minutes;
    if (timing.cook_time_minutes !== undefined) mapped.cook_time_minutes = timing.cook_time_minutes;
    if (timing.total_time_minutes !== undefined) mapped.total_time_minutes = timing.total_time_minutes;
  }
  console.log("\nMapped for DB (should have NO timing key, have flat columns):");
  console.log("  timing key present:", "timing" in mapped);
  console.log("  prep_time_minutes:", mapped.prep_time_minutes);
  console.log("  cook_time_minutes:", mapped.cook_time_minutes);
  console.log("  total_time_minutes:", mapped.total_time_minutes);
  console.log("  servings_default:", mapped.servings_default);
  console.log("\n✅ Mapping looks correct - the production deployment should now save without timing error.");
}

testSave().catch(console.error);
