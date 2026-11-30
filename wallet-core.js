import { HDKey } from "@scure/bip32";
import {
  generateMnemonic,
  mnemonicToSeedWebcrypto,
  validateMnemonic,
} from "@scure/bip39";
import { wordlist as english } from "@scure/bip39/wordlists/english.js";
import { privateKeyToAccount } from "viem/accounts";

export const ETHEREUM_DERIVATION_PATH = "m/44'/60'/0'/0/0";
export const TRON_DERIVATION_PATH = "m/44'/195'/0'/0/0";
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function bytesToHex(bytes) {
  return "0x" + Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function concatBytes(left, right) {
  const result = new Uint8Array(left.length + right.length);
  result.set(left, 0);
  result.set(right, left.length);
  return result;
}

async function sha256(bytes) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return new Uint8Array(digest);
}

function base58Encode(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1;

  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);

  let encoded = "";
  while (value > 0n) {
    const remainder = Number(value % 58n);
    value /= 58n;
    encoded = BASE58_ALPHABET[remainder] + encoded;
  }
  return "1".repeat(zeros) + encoded;
}

function base58Decode(text) {
  if (typeof text !== "string" || text.length === 0) {
    throw new TypeError("Invalid Base58 value.");
  }

  let value = 0n;
  for (const character of text) {
    const digit = BASE58_ALPHABET.indexOf(character);
    if (digit < 0) throw new TypeError("Invalid Base58 character.");
    value = value * 58n + BigInt(digit);
  }

  let hex = value.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  const decoded = value === 0n
    ? new Uint8Array()
    : Uint8Array.from(hex.match(/.{2}/g), (pair) => Number.parseInt(pair, 16));

  let zeros = 0;
  while (zeros < text.length && text[zeros] === "1") zeros += 1;
  const result = new Uint8Array(zeros + decoded.length);
  result.set(decoded, zeros);
  return result;
}

export function normalizeMnemonic(value) {
  return String(value || "")
    .normalize("NFKD")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

export function isValidMnemonic(value) {
  const normalized = normalizeMnemonic(value);
  return validateMnemonic(normalized, english);
}

export async function tronAddressFromEthereumAddress(ethereumAddress) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(ethereumAddress)) {
    throw new TypeError("Invalid EVM address.");
  }

  const evmBytes = Uint8Array.from(
    ethereumAddress.slice(2).match(/.{2}/g),
    (pair) => Number.parseInt(pair, 16),
  );

  // TRON mainnet addresses are Base58Check(0x41 || 20-byte account address).
  const payload = new Uint8Array(21);
  payload[0] = 0x41;
  payload.set(evmBytes, 1);

  const firstHash = await sha256(payload);
  const secondHash = await sha256(firstHash);
  const checksum = secondHash.slice(0, 4);
  return base58Encode(concatBytes(payload, checksum));
}

export async function isValidTronAddress(address) {
  try {
    const decoded = base58Decode(address);
    if (decoded.length !== 25 || decoded[0] !== 0x41) return false;

    const payload = decoded.slice(0, 21);
    const suppliedChecksum = decoded.slice(21);
    const firstHash = await sha256(payload);
    const expectedChecksum = (await sha256(firstHash)).slice(0, 4);

    return suppliedChecksum.every((byte, index) => byte === expectedChecksum[index]);
  } catch {
    return false;
  }
}

export async function restoreWallet(mnemonic) {
  const normalized = normalizeMnemonic(mnemonic);
  if (!validateMnemonic(normalized, english)) {
    throw new Error("La phrase de récupération est invalide.");
  }

  let seed;
  let root;
  let ethereumNode;
  let tronNode;

  try {
    seed = await mnemonicToSeedWebcrypto(normalized);
    root = HDKey.fromMasterSeed(seed);

    ethereumNode = root.derive(ETHEREUM_DERIVATION_PATH);
    tronNode = root.derive(TRON_DERIVATION_PATH);

    const ethereumPrivateKey = ethereumNode.privateKey;
    const tronPrivateKey = tronNode.privateKey;
    if (!ethereumPrivateKey || !tronPrivateKey) {
      throw new Error("Impossible de dériver les clés du portefeuille.");
    }

    // Only public addresses leave this function. Private-key byte copies are cleared.
    const ethereumAddress = privateKeyToAccount(bytesToHex(ethereumPrivateKey)).address;
    const tronEvmAddress = privateKeyToAccount(bytesToHex(tronPrivateKey)).address;
    ethereumPrivateKey.fill(0);
    tronPrivateKey.fill(0);

    const tronAddress = await tronAddressFromEthereumAddress(tronEvmAddress);
    return {
      mnemonic: normalized,
      ethereumAddress,
      tronAddress,
    };
  } finally {
    if (ethereumNode) ethereumNode.wipePrivateData();
    if (tronNode) tronNode.wipePrivateData();
    if (root) root.wipePrivateData();
    if (seed) seed.fill(0);
  }
}

export async function createWallet() {
  const mnemonic = generateMnemonic(english, 256);
  return restoreWallet(mnemonic);
}
