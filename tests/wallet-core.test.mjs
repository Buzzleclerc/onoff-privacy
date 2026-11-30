import assert from "node:assert/strict";
import test from "node:test";

import {
  createWallet,
  isValidMnemonic,
  isValidTronAddress,
  restoreWallet,
} from "../wallet-core.js";

const SAMPLE_MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

test("BIP-39 sample phrase validates and restores Ethereum and TRON addresses", async () => {
  assert.equal(isValidMnemonic(SAMPLE_MNEMONIC), true);

  const wallet = await restoreWallet(SAMPLE_MNEMONIC);
  assert.match(wallet.ethereumAddress, /^0x[0-9a-fA-F]{40}$/);
  assert.match(wallet.tronAddress, /^T[1-9A-HJ-NP-Za-km-z]{33}$/);
  assert.equal(await isValidTronAddress(wallet.tronAddress), true);
  assert.equal(wallet.mnemonic, SAMPLE_MNEMONIC);
});

test("invalid or altered recovery phrases are rejected", async () => {
  assert.equal(isValidMnemonic("one two three four"), false);
  await assert.rejects(() => restoreWallet("one two three four"));
  await assert.rejects(() => restoreWallet(
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon"
  ));
});

test("new wallet uses a valid 24-word BIP-39 phrase and distinct network paths", async () => {
  const wallet = await createWallet();
  assert.equal(wallet.mnemonic.split(" ").length, 24);
  assert.equal(isValidMnemonic(wallet.mnemonic), true);
  assert.match(wallet.ethereumAddress, /^0x[0-9a-fA-F]{40}$/);
  assert.match(wallet.tronAddress, /^T[1-9A-HJ-NP-Za-km-z]{33}$/);
  assert.notEqual(wallet.ethereumAddress.toLowerCase(), wallet.tronAddress.toLowerCase());
  assert.equal(await isValidTronAddress(wallet.tronAddress), true);
});

test("TRON checksum validation rejects modified addresses", async () => {
  const wallet = await restoreWallet(SAMPLE_MNEMONIC);
  const changed = wallet.tronAddress.slice(0, -1) +
    (wallet.tronAddress.endsWith("1") ? "2" : "1");
  assert.equal(await isValidTronAddress(changed), false);
  assert.equal(await isValidTronAddress("Tinvalid"), false);
});
