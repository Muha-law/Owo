// One-time: creates owó's fee-payer wallet. Appends SPONSOR_SECRET_KEY (base58, 64-byte Solana secret key, importable
// into Phantom/Solflare to recover funds) to .env.local and prints only the public address. Refuses if one exists.
import fs from "node:fs";
import { createKeyPairSignerFromBytes, getBase58Decoder } from "@solana/kit";

const file = ".env.local";
const env = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
if (/^SPONSOR_SECRET_KEY=/m.test(env)) throw new Error("SPONSOR_SECRET_KEY already exists in .env.local; not replacing it");
const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const seed = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).slice(-32);
const pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
const secret = new Uint8Array([...seed, ...pub]);
const signer = await createKeyPairSignerFromBytes(secret); // also checks the pair matches
fs.appendFileSync(file, `${env.endsWith("\n") || !env ? "" : "\n"}SPONSOR_SECRET_KEY=${getBase58Decoder().decode(secret)}\n`);
console.log(`Fee wallet address: ${signer.address}`);
