"use server";

/**
 * app/actions/auth.ts — Server Actions for authentication.
 *
 * Distributed Systems note:
 *   Server Actions run exclusively on the server node. The client sends a
 *   POST request (Remote Invocation) to the Next.js server, which then
 *   communicates with Supabase Auth over HTTPS. Credentials never travel
 *   directly from the browser to Supabase — the server acts as a trusted
 *   intermediary node in the distributed system.
 */

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const fullName = formData.get("full_name") as string;

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName || email.split("@")[0] },
    },
  });

  if (error) return { error: error.message };
  redirect("/auctions");
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message };
  redirect("/auctions");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
