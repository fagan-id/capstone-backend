import { test } from "node:test";
import assert from "node:assert/strict";
import { passwordSeed } from "../e2e/helpers.js";

test("passwordSeed melempar bila SEED_PASSWORD kosong", () => {
  const asli = process.env.SEED_PASSWORD;
  try {
    delete process.env.SEED_PASSWORD;
    assert.throws(() => passwordSeed(), /SEED_PASSWORD wajib diisi/);
  } finally {
    if (asli === undefined) delete process.env.SEED_PASSWORD;
    else process.env.SEED_PASSWORD = asli;
  }
});

test("passwordSeed mengembalikan nilai env", () => {
  const asli = process.env.SEED_PASSWORD;
  try {
    process.env.SEED_PASSWORD = "rahasia-uji-123";
    assert.equal(passwordSeed(), "rahasia-uji-123");
  } finally {
    if (asli === undefined) delete process.env.SEED_PASSWORD;
    else process.env.SEED_PASSWORD = asli;
  }
});
