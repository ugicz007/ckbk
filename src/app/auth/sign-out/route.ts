import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  
  // Check if a user's session exists
  const { data: { user } } = await supabase.auth.getUser();

  if (user) {
    await supabase.auth.signOut();
  }

  const origin = new URL(request.url).origin;
  return NextResponse.redirect(`${origin}/login`, {
    status: 303, // See Other (forces method change to GET)
  });
}
