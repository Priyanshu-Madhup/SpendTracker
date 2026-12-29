// Who the AI service serves, checked against a stand-in for Clerk and OpenRouter: bun test server
import { expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const pair = () => generateKeyPairSync("rsa", { modulusLength: 2048 });
const real = pair(), forged = pair();
const clerk = Bun.serve({ port: 0, fetch: () => Response.json({ keys: [{ ...real.publicKey.export({ format: "jwk" }), kid: "k1" }] }) });
const issuer = `http://localhost:${clerk.port}`;
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(email: string, { key = real.privateKey, exp = 60, iss = issuer } = {}) {
  const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss, email, exp: Math.floor(Date.now() / 1000) + exp })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
}

const port = 40000 + Math.floor(Math.random() * 10000);
Object.assign(Bun.env, { PORT: String(port), OPENROUTER_API_KEY: "test", OPENROUTER_MODEL: "test", RAILWAY_VOLUME_MOUNT_PATH: mkdtempSync(`${tmpdir()}/relay-`), CLERK_ISSUER: issuer });
let model = '{"answer":"ok"}';
const realFetch = globalThis.fetch;
globalThis.fetch = ((url: any, init: any) => String(url).includes("openrouter.ai")
  ? Promise.resolve(Response.json({ choices: [{ message: { content: model } }] }))
  : realFetch(url, init)) as typeof fetch;
await import("./index.ts");

const ask = async (app: string, proof = "") => (await realFetch(`http://localhost:${port}/ask`, {
  method: "POST", headers: { "x-app-token": app.repeat(32), ...(proof && { "x-clerk-token": proof }) },
  body: JSON.stringify({ question: "q", db: {}, rounds: [] }),
})).status;

test("who is served", async () => {
  expect(await ask("a")).toBe(401); // no sign-in, no service
  expect(await ask("b", jwt("friend@example.com", { key: forged.privateKey }))).toBe(401);
  expect(await ask("b", jwt("friend@example.com", { exp: -60 }))).toBe(401);
  expect(await ask("b", jwt("friend@example.com", { iss: "https://elsewhere.example" }))).toBe(401);
  expect(await ask("b", jwt("friend@example.com"))).toBe(200); // anyone signed in
  expect(await ask("b")).toBe(200); // remembered
  expect(await ask("c", jwt("stranger@example.com"))).toBe(200);
  for (let i = 0; i < 98; i++) await ask("b");
  expect(await ask("b")).toBe(429); // one person's day is used up
  expect(await ask("c")).toBe(200);
});

test("cards sent without words are still an answer", async () => {
  model = '{"show":["t1"]}';
  const res = await realFetch(`http://localhost:${port}/ask`, {
    method: "POST", headers: { "x-app-token": "d".repeat(32), "x-clerk-token": jwt("cards@example.com") },
    body: JSON.stringify({ question: "q", db: {}, rounds: [] }),
  });
  expect(await res.json()).toEqual({ answer: "Here is what I found.", show: ["t1"] });
});
