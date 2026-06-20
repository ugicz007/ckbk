import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getRecipes } from "@/lib/db";
import Dashboard from "@/components/Dashboard";

export default async function Page() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch initial recipes for the user
  let initialRecipes: any[] = [];
  try {
    initialRecipes = await getRecipes(user.id);
  } catch (error) {
    console.error("Failed to load recipes in server component:", error);
  }

  return <Dashboard initialRecipes={initialRecipes} user={user} />;
}
