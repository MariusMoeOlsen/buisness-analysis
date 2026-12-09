// Interview codeword: typing the codeword in the chat removes the per-visitor
// question limit for one hour (the site-wide daily cap still applies).
//
// The codeword is NOT in the code (the repo is public). It comes from the
// UNLOCK_CODE environment variable, set in Vercel. If it isn't set, the feature
// is off and the word is just a normal question.
//
// The unlock is stored in a signed cookie rather than in server memory: on
// serverless hosting each instance has its own memory, but a cookie travels with
// every request. The signature (HMAC) means the cookie can't be forged or
// extended without knowing the secret.

import { createHmac, timingSafeEqual } from "node:crypto";

const COOKIE_NAME = "vp_unlock";
export const UNLOCK_DURATION_MS = 60 * 60 * 1000;

function secret(): string | null {
  const code = process.env.UNLOCK_CODE?.trim();
  return code ? code : null;
}

function sign(expiresAt: number, key: string): string {
  return createHmac("sha256", key).update(`unlock:${expiresAt}`).digest("base64url");
}

/** True when the message is exactly the codeword (case and surrounding spaces ignored). */
export function isUnlockCode(text: string): boolean {
  const code = secret();
  return code !== null && text.trim().toLowerCase() === code.toLowerCase();
}

/** A Set-Cookie value that unlocks the visitor for one hour. */
export function createUnlockCookie(now = Date.now()): { cookie: string; expiresAt: number } {
  const key = secret();
  if (!key) throw new Error("UNLOCK_CODE is not set");
  const expiresAt = now + UNLOCK_DURATION_MS;
  const attributes = [
    `${COOKIE_NAME}=${expiresAt}.${sign(expiresAt, key)}`,
    "Path=/",
    `Max-Age=${UNLOCK_DURATION_MS / 1000}`,
    "HttpOnly", // not readable from JavaScript in the page
    "SameSite=Lax",
    ...(process.env.NODE_ENV === "production" ? ["Secure"] : []),
  ];
  return { cookie: attributes.join("; "), expiresAt };
}

/** True when the request carries a valid, unexpired unlock cookie. */
export function hasValidUnlock(request: Request, now = Date.now()): boolean {
  const key = secret();
  if (!key) return false;

  const value = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
  if (!value) return false;

  const [expiresText, signature] = value.split(".");
  const expiresAt = Number(expiresText);
  if (!Number.isFinite(expiresAt) || !signature || expiresAt <= now) return false;

  const expected = Buffer.from(sign(expiresAt, key));
  const actual = Buffer.from(signature);
  // Compare in constant time so the signature can't be guessed byte by byte.
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** "14:32" in Norwegian time. */
export function osloTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("nb-NO", {
    timeZone: "Europe/Oslo",
    hour: "2-digit",
    minute: "2-digit",
  });
}
