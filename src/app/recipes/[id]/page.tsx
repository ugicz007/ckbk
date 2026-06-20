import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getRecipe } from "@/lib/db";
import RecipeDetail from "@/components/RecipeDetail";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function Page({ params }: PageProps) {
  const { id } = await params;
  
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const result = await getRecipe(id, user.id);

  if (!result) {
    notFound();
  }

  const { recipe, permission, masterRecipe, variants } = result;

  return (
    <RecipeDetail 
      recipe={recipe} 
      permission={permission} 
      user={user} 
      masterRecipe={masterRecipe} 
      variants={variants} 
    />
  );
}
