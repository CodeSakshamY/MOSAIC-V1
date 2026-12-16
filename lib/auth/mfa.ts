"use server";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth/session";
import { supabaseBrowserEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const pendingCookie = "mosaic-mfa-pending";
const codesCookie = "mosaic-mfa-codes";

function hashCode(code: string) {
  return createHash("sha256").update(code.trim().toLowerCase()).digest("hex");
}

function parsePending(raw: string) {
  try {
    const pending = JSON.parse(raw) as { factorId?: string; secret?: string };
    return pending.factorId && pending.secret ? pending : null;
  } catch {
    return null;
  }
}

function recoveryCode() {
  return randomBytes(5).toString("hex");
}

async function cookieJar() {
  return cookies();
}

export async function beginAuthenticator() {
  const member = await getMember();
  if (!member) redirect("/profile?next=/settings");
  const supabase = await createClient();
  const { data: listed } = await supabase.auth.mfa.listFactors();
  for (const factor of listed?.totp ?? []) {
    if (factor.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator" });
  if (error || !data?.totp?.secret || !data.id) redirect("/settings?mfa=failed");
  const jar = await cookieJar();
  jar.set(pendingCookie, JSON.stringify({ factorId: data.id, secret: data.totp.secret }), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  redirect("/settings?mfa=setup");
}

export async function confirmAuthenticator(formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/settings");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  const jar = await cookieJar();
  const raw = jar.get(pendingCookie)?.value;
  const pending = raw ? parsePending(raw) : null;
  if (!pending?.factorId || !/^\d{6}$/.test(code)) redirect("/settings?mfa=failed");
  const supabase = await createClient();
  const challenge = await supabase.auth.mfa.challenge({ factorId: pending.factorId });
  if (challenge.error || !challenge.data?.id) redirect("/settings?mfa=failed");
  const verified = await supabase.auth.mfa.verify({
    factorId: pending.factorId,
    challengeId: challenge.data.id,
    code,
  });
  if (verified.error) redirect("/settings?mfa=failed");
  const codes = Array.from({ length: 8 }, recoveryCode);
  const { error } = await supabase.rpc("store_recovery_codes", { hashes: codes.map(hashCode) });
  if (error) redirect("/settings?mfa=failed");
  const enabled = await supabase.rpc("set_mfa_enabled", { enabled: true });
  if (enabled.error) redirect("/settings?mfa=failed");
  jar.set(codesCookie, codes.join(" "), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  jar.delete(pendingCookie);
  redirect("/settings?mfa=codes");
}

export async function clearRecoveryCodes() {
  const jar = await cookieJar();
  jar.delete(codesCookie);
  redirect("/settings");
}

export async function verifySignInCode(formData: FormData) {
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) redirect("/login/verify?error=code");
  const supabase = await createClient();
  const { data: listed } = await supabase.auth.mfa.listFactors();
  const factor = listed?.totp?.find((item) => item.status === "verified");
  if (!factor) redirect("/login/verify?error=code");
  const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id });
  if (challenge.error || !challenge.data?.id) redirect("/login/verify?error=code");
  const verified = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.data.id, code });
  if (verified.error) redirect("/login/verify?error=code");
  redirect("/");
}

export async function useRecoveryCode(formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile");
  const back = String(formData.get("back") ?? "verify");
  const fail = back === "settings" ? "/settings?mfa=failed" : "/login/verify?error=recovery";
  const code = String(formData.get("recovery") ?? "").trim().toLowerCase();
  if (!/^[a-f0-9]{10}$/.test(code)) redirect(fail);
  const supabase = await createClient();
  const { data: used } = await supabase.rpc("consume_recovery_code", { code_hash: hashCode(code) });
  if (used !== true) redirect(fail);
  const { data: listed } = await supabase.auth.mfa.listFactors();
  const removed = await deleteFactors(member.id, (listed?.totp ?? []).map((factor) => factor.id));
  if (!removed) redirect(fail);
  await supabase.rpc("set_mfa_enabled", { enabled: false });
  redirect("/settings?mfa=reset");
}

export async function removeAuthenticator(formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/settings");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) redirect("/settings?mfa=failed");
  const supabase = await createClient();
  const { data: listed } = await supabase.auth.mfa.listFactors();
  const factor = listed?.totp?.find((item) => item.status === "verified");
  if (!factor) redirect("/settings?mfa=failed");
  const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id });
  if (challenge.error || !challenge.data?.id) redirect("/settings?mfa=failed");
  const verified = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.data.id, code });
  if (verified.error) redirect("/settings?mfa=failed");
  const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
  if (error) redirect("/settings?mfa=failed");
  await supabase.rpc("set_mfa_enabled", { enabled: false });
  redirect("/settings?mfa=removed");
}

async function deleteFactors(userId: string, factorIds: string[]) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return false;
  const { url } = supabaseBrowserEnv();
  for (const factorId of factorIds) {
    const response = await fetch(`${url}/auth/v1/admin/users/${userId}/factors/${factorId}`, {
      method: "DELETE",
      headers: { apikey: secret, Authorization: `Bearer ${secret}` },
    });
    if (!response.ok) return false;
  }
  return true;
}
