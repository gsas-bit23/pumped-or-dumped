// Client for the POD devnet program (graduation calls). Manual Borsh encoding; layout matches programs/pod.
import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";

export const POD_PROGRAM_ID = new PublicKey("Bk3Fef1cBh2CHMhmd31w5FXq2KiwwjEhmnoCm1NpkEQt");
export const ATTEST_AUTHORITY = new PublicKey("4pHAz6tGw69xFHGKyQETkdBEBMaUKDymUeDafj4EJybq");
const DISC = {
  init_config: [23, 235, 115, 232, 168, 96, 1, 231],
  make_call: [58, 91, 240, 219, 20, 47, 54, 38],
  resolve_call: [192, 122, 132, 115, 179, 207, 122, 126],
  Call: [62, 231, 169, 58, 154, 150, 83, 196],
};

export const configPda = () => PublicKey.findProgramAddressSync([Buffer.from("config")], POD_PROGRAM_ID)[0];
export const callPda = (caller: PublicKey, mint: PublicKey, kind: number) =>
  PublicKey.findProgramAddressSync([Buffer.from("call"), caller.toBuffer(), mint.toBuffer(), Buffer.from([kind])], POD_PROGRAM_ID)[0];

/** USD price -> u64 with 12 decimals (memecoin prices are ~1e-5). */
export const toE12 = (usd: number) => BigInt(Math.max(0, Math.round(usd * 1e12)));
export const fromE12 = (v: bigint | number) => Number(v) / 1e12;

export function ixInitConfig(authority: PublicKey) {
  return new TransactionInstruction({
    programId: POD_PROGRAM_ID,
    keys: [
      { pubkey: configPda(), isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(DISC.init_config),
  });
}

export function ixMakeCall(a: { caller: PublicKey; authority: PublicKey; mint: PublicKey; kind: number; horizonS: number; entryPriceE12: bigint; progressBps: number; attestedAt: number }) {
  const d = Buffer.alloc(8 + 32 + 1 + 4 + 8 + 2 + 8);
  let o = 0;
  Buffer.from(DISC.make_call).copy(d, o); o += 8;
  a.mint.toBuffer().copy(d, o); o += 32;
  d.writeUInt8(a.kind, o); o += 1;
  d.writeUInt32LE(a.horizonS, o); o += 4;
  d.writeBigUInt64LE(a.entryPriceE12, o); o += 8;
  d.writeUInt16LE(a.progressBps, o); o += 2;
  d.writeBigInt64LE(BigInt(a.attestedAt), o);
  return new TransactionInstruction({
    programId: POD_PROGRAM_ID,
    keys: [
      { pubkey: configPda(), isSigner: false, isWritable: true },
      { pubkey: callPda(a.caller, a.mint, a.kind), isSigner: false, isWritable: true },
      { pubkey: a.caller, isSigner: true, isWritable: true },
      { pubkey: a.authority, isSigner: true, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: d,
  });
}

export function ixResolveCall(a: { authority: PublicKey; call: PublicKey; status: number; exitPriceE12: bigint; retBps: number }) {
  const d = Buffer.alloc(8 + 1 + 8 + 4);
  Buffer.from(DISC.resolve_call).copy(d, 0);
  d.writeUInt8(a.status, 8);
  d.writeBigUInt64LE(a.exitPriceE12, 9);
  d.writeInt32LE(Math.max(-2147483648, Math.min(2147483647, Math.round(a.retBps))), 17);
  return new TransactionInstruction({
    programId: POD_PROGRAM_ID,
    keys: [
      { pubkey: configPda(), isSigner: false, isWritable: true },
      { pubkey: a.call, isSigner: false, isWritable: true },
      { pubkey: a.authority, isSigner: true, isWritable: false },
    ],
    data: d,
  });
}

export interface CallAccount {
  caller: string;
  mint: string;
  kind: number;
  horizonS: number;
  createdAt: number;
  createdSlot: number;
  entryPriceE12: bigint;
  progressBps: number;
  status: number;
  resolvedAt: number;
  exitPriceE12: bigint;
  retBps: number;
}
export const CALL_ACCOUNT_SIZE = 8 + 32 + 32 + 1 + 4 + 8 + 8 + 8 + 2 + 1 + 8 + 8 + 4 + 1;
export function isCallAccount(data: Uint8Array) {
  return data.length >= CALL_ACCOUNT_SIZE && DISC.Call.every((b, i) => data[i] === b);
}
export function decodeCall(data: Uint8Array): CallAccount {
  const b = Buffer.from(data);
  let o = 8;
  const caller = new PublicKey(b.subarray(o, o + 32)).toBase58(); o += 32;
  const mint = new PublicKey(b.subarray(o, o + 32)).toBase58(); o += 32;
  const kind = b.readUInt8(o); o += 1;
  const horizonS = b.readUInt32LE(o); o += 4;
  const createdAt = Number(b.readBigInt64LE(o)); o += 8;
  const createdSlot = Number(b.readBigUInt64LE(o)); o += 8;
  const entryPriceE12 = b.readBigUInt64LE(o); o += 8;
  const progressBps = b.readUInt16LE(o); o += 2;
  const status = b.readUInt8(o); o += 1;
  const resolvedAt = Number(b.readBigInt64LE(o)); o += 8;
  const exitPriceE12 = b.readBigUInt64LE(o); o += 8;
  const retBps = b.readInt32LE(o);
  return { caller, mint, kind, horizonS, createdAt, createdSlot, entryPriceE12, progressBps, status, resolvedAt, exitPriceE12, retBps };
}
