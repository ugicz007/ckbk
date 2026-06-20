import { createClient, createServiceClient } from "./supabase/server";
import { upsertRecipeEmbedding } from "./recipe-embeddings";

export interface RecipeInput {
  title: string;
  description?: string;
  servings?: {
    default: number;
    unit: string;
  };
  servings_default?: number;
  servings_unit?: string;
  prep_time_minutes?: number;
  cook_time_minutes?: number;
  total_time_minutes?: number;
  difficulty?: "easy" | "medium" | "hard";
  categories?: string[];
  ingredients?: any;
  instructions?: any;
  media?: any;
  source?: any;
  is_public?: boolean;
  parent_recipe_id?: string | null;
  variant_name?: string | null;
}

function mapRecipeInput(recipe: any) {
  if (!recipe) return recipe;
  const { servings, timing, ...rest } = recipe;
  const mapped: any = { ...rest };

  // Flatten servings object → flat DB columns
  if (servings) {
    if (servings.default !== undefined) mapped.servings_default = servings.default;
    if (servings.unit !== undefined) mapped.servings_unit = servings.unit;
  }

  // Flatten timing object → flat DB columns
  if (timing) {
    if (timing.prep_time_minutes !== undefined) mapped.prep_time_minutes = timing.prep_time_minutes;
    if (timing.cook_time_minutes !== undefined) mapped.cook_time_minutes = timing.cook_time_minutes;
    if (timing.total_time_minutes !== undefined) mapped.total_time_minutes = timing.total_time_minutes;
  }

  return mapped;
}

function mapRecipeOutput(recipe: any) {
  if (!recipe) return recipe;
  const { servings_default, servings_unit, prep_time_minutes, cook_time_minutes, total_time_minutes, ...rest } = recipe;
  return {
    ...rest,
    servings: {
      default: servings_default ?? 4,
      unit: servings_unit ?? "porcí"
    },
    timing: {
      prep_time_minutes: prep_time_minutes ?? null,
      cook_time_minutes: cook_time_minutes ?? null,
      total_time_minutes: total_time_minutes ?? null,
    }
  };
}

async function findUserByEmail(adminSupabase: ReturnType<typeof createServiceClient>, email: string) {
  const normalized = email.trim().toLowerCase();
  let page = 1;
  const perPage = 1000;

  while (true) {
    const { data, error } = await adminSupabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw error;
    }

    const match = data.users.find((u) => u.email?.toLowerCase() === normalized);
    if (match) {
      return match;
    }

    if (data.users.length < perPage) {
      return null;
    }

    page += 1;
  }
}


export async function getRecipes(userId: string) {
  const supabase = await createClient();

  // Get recipes owned by the user or where the user has shared permissions
  // Relying on database Row-Level Security (RLS) to enforce access control
  const { data, error } = await supabase
    .from("cookbook_recipes")
    .select(`
      *,
      cookbook_recipe_permissions!left(user_id, permission_level)
    `)
    .is("parent_recipe_id", null);

  if (error) {
    console.error("Error fetching recipes:", error);
    throw error;
  }

  // Deduplicate and return (since left join on permissions can duplicate rows)
  const uniqueRecipes = new Map();
  data.forEach((item: any) => {
    uniqueRecipes.set(item.id, item);
  });

  return Array.from(uniqueRecipes.values()).map(mapRecipeOutput);
}

export async function getRecipe(recipeId: string, userId: string) {
  const supabase = await createClient();

  // 1. Fetch the recipe
  const { data: recipe, error: recipeError } = await supabase
    .from("cookbook_recipes")
    .select("*")
    .eq("id", recipeId)
    .single();

  if (recipeError || !recipe) {
    console.error("Error fetching recipe:", recipeError);
    return null;
  }

  // 2. Check public status or owner status
  let permission = "reader";
  if (recipe.owner_id === userId) {
    permission = "owner";
  } else if (!recipe.is_public) {
    // Check shared permissions
    const { data: perm, error: permError } = await supabase
      .from("cookbook_recipe_permissions")
      .select("permission_level")
      .eq("recipe_id", recipeId)
      .eq("user_id", userId)
      .single();

    if (permError || !perm) {
      console.error("Access denied or no permission record:", permError);
      return null;
    }
    permission = perm.permission_level;
  }

  // 3. Determine master recipe ID and variants
  const masterId = recipe.parent_recipe_id || recipe.id;
  
  // Fetch master recipe if current is a variant, otherwise master is the recipe itself
  let masterRecipe = recipe.parent_recipe_id ? null : recipe;
  if (recipe.parent_recipe_id) {
    const { data: master } = await supabase
      .from("cookbook_recipes")
      .select("*")
      .eq("id", recipe.parent_recipe_id)
      .single();
    if (master) {
      masterRecipe = master;
    }
  }

  // Fetch all accessible variants of this master recipe
  // (RLS automatically filters so user only sees public variants or their own variants)
  const { data: variants } = await supabase
    .from("cookbook_recipes")
    .select("*")
    .eq("parent_recipe_id", masterId);

  return {
    recipe: mapRecipeOutput(recipe),
    permission,
    masterRecipe: masterRecipe ? mapRecipeOutput(masterRecipe) : null,
    variants: (variants || []).map(mapRecipeOutput)
  };
}

export async function createRecipe(recipe: RecipeInput, userId: string) {
  const supabase = await createClient();
  const dbInput = mapRecipeInput(recipe);

  const { data, error } = await supabase
    .from("cookbook_recipes")
    .insert({
      ...dbInput,
      owner_id: userId,
    })
    .select()
    .single();

  if (error) {
    console.error("Error creating recipe:", error);
    throw error;
  }

  const mapped = mapRecipeOutput(data);
  try {
    await upsertRecipeEmbedding({ ...data, ...mapped });
  } catch (embedErr) {
    console.error("Embedding generation failed for new recipe:", embedErr);
  }

  return mapped;
}

export async function updateRecipe(recipeId: string, recipe: RecipeInput, userId: string) {
  const supabase = await createClient();
  const dbInput = mapRecipeInput(recipe);

  // 1. Check if user is owner or editor
  const access = await getRecipe(recipeId, userId);
  if (!access || (access.permission !== "owner" && access.permission !== "editor")) {
    throw new Error("You do not have permission to edit this recipe");
  }

  const { data, error } = await supabase
    .from("cookbook_recipes")
    .update({
      ...dbInput,
      updated_at: new Date().toISOString(),
    })
    .eq("id", recipeId)
    .select()
    .single();

  if (error) {
    console.error("Error updating recipe:", error);
    throw error;
  }

  const mapped = mapRecipeOutput(data);
  try {
    await upsertRecipeEmbedding({ ...data, ...mapped });
  } catch (embedErr) {
    console.error("Embedding generation failed for updated recipe:", embedErr);
  }

  return mapped;
}

export async function deleteRecipe(recipeId: string, userId: string) {
  const supabase = await createClient();

  // 1. Validate owner
  const { data: recipe, error: recipeError } = await supabase
    .from("cookbook_recipes")
    .select("owner_id")
    .eq("id", recipeId)
    .single();

  if (recipeError || !recipe) {
    throw new Error("Recipe not found");
  }

  if (recipe.owner_id !== userId) {
    throw new Error("Only the owner can delete this recipe");
  }

  const { error } = await supabase
    .from("cookbook_recipes")
    .delete()
    .eq("id", recipeId);

  if (error) {
    console.error("Error deleting recipe:", error);
    throw error;
  }

  return true;
}

export async function shareRecipe(recipeId: string, targetEmail: string, level: "reader" | "editor", ownerId: string) {
  const supabase = await createClient();

  // 1. Validate owner
  const { data: recipe, error: recipeError } = await supabase
    .from("cookbook_recipes")
    .select("owner_id")
    .eq("id", recipeId)
    .single();

  if (recipeError || !recipe || recipe.owner_id !== ownerId) {
    throw new Error("Access denied. Only the recipe owner can share it.");
  }

  // 2. Find target user by email in auth.users (requires service role / admin check or we do a search via public users view if configured, or RPC)
  // In Supabase, standard client cannot query auth.users directly. So we can use the Service Role Client!
  const adminSupabase = createServiceClient();

  let targetUser;
  try {
    targetUser = await findUserByEmail(adminSupabase, targetEmail);
  } catch (userError) {
    console.error("Error finding target user:", userError);
    throw new Error("Failed to search users.");
  }
  
  if (!targetUser) {
    throw new Error(`Uživatel s e-mailem ${targetEmail} nebyl v aplikaci nalezen.`);
  }

  if (targetUser.id === ownerId) {
    throw new Error("Nemůžete nasdílet recept sami sobě.");
  }

  // 3. Insert or update share permissions
  const { data, error } = await supabase
    .from("cookbook_recipe_permissions")
    .upsert({
      recipe_id: recipeId,
      user_id: targetUser.id,
      permission_level: level,
    })
    .select()
    .single();

  if (error) {
    console.error("Error sharing recipe:", error);
    throw error;
  }

  return { email: targetEmail, permission: level };
}

export async function getRecipeShares(recipeId: string, userId: string) {
  const adminSupabase = createServiceClient();

  // Only recipe owner can see full shares list
  const { data: recipe } = await adminSupabase
    .from("cookbook_recipes")
    .select("owner_id")
    .eq("id", recipeId)
    .single();

  if (!recipe || recipe.owner_id !== userId) {
    return [];
  }

  const { data: permissions } = await adminSupabase
    .from("cookbook_recipe_permissions")
    .select("user_id, permission_level")
    .eq("recipe_id", recipeId);

  if (!permissions || !permissions.length) return [];

  const shares = await Promise.all(
    permissions.map(async (p) => {
      const { data: userData } = await adminSupabase.auth.admin.getUserById(p.user_id);
      return {
        userId: p.user_id,
        email: userData?.user?.email || "Neznámý uživatel",
        permission: p.permission_level,
      };
    })
  );

  return shares;
}
