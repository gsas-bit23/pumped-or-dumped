import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair, PublicKey } from "@solana/web3.js";
import { ixMakeCall, ixResolveCall, decodeCall, callPda, configPda, toE12, fromE12, CALL_ACCOUNT_SIZE, POD_PROGRAM_ID } from "../src/pod-program.ts";

test("make_call encoding and PDA seeds", () => {
  const caller = Keypair.generate().publicKey, auth = Keypair.generate().publicKey, mint = Keypair.generate().publicKey;
  const ix = ixMakeCall({ caller, authority: auth, mint, kind: 2, horizonS: 1800, entryPriceE12: toE12(0.0000215), progressBps: 6247, attestedAt: 1797000000 });
  assert.equal(ix.data.length, 8 + 32 + 1 + 4 + 8 + 2 + 8);
  assert.ok(ix.keys[1].pubkey.equals(callPda(caller, mint, 2)));
  assert.ok(ix.keys[0].pubkey.equals(configPda()));
  assert.equal(ix.data.readUInt16LE(8 + 32 + 1 + 4 + 8), 6247);
  assert.ok(ix.programId.equals(POD_PROGRAM_ID));
  const r = ixResolveCall({ authority: auth, call: callPda(caller, mint, 2), status: 1, exitPriceE12: 5n, retBps: -1234 });
  assert.equal(r.data.readInt32LE(17), -1234);
});

test("Call account decode round trip", () => {
  const b = Buffer.alloc(CALL_ACCOUNT_SIZE);
  Buffer.from([62, 231, 169, 58, 154, 150, 83, 196]).copy(b, 0);
  const caller = Keypair.generate().publicKey, mint = Keypair.generate().publicKey;
  caller.toBuffer().copy(b, 8);
  mint.toBuffer().copy(b, 40);
  b.writeUInt8(1, 72);
  b.writeUInt32LE(86400, 73);
  b.writeBigInt64LE(1797000000n, 77);
  b.writeBigUInt64LE(123n, 85);
  b.writeBigUInt64LE(toE12(0.00002), 93);
  b.writeUInt16LE(5000, 101);
  b.writeUInt8(2, 103);
  b.writeInt32LE(-9000, 120);
  const c = decodeCall(b);
  assert.equal(c.caller, caller.toBase58());
  assert.equal(new PublicKey(c.mint).toBase58(), mint.toBase58());
  assert.equal(c.kind, 1);
  assert.equal(c.horizonS, 86400);
  assert.equal(c.createdSlot, 123);
  assert.ok(Math.abs(fromE12(c.entryPriceE12) - 0.00002) < 1e-15);
  assert.equal(c.progressBps, 5000);
  assert.equal(c.status, 2);
  assert.equal(c.retBps, -9000);
});
