import test from "node:test";
import assert from "node:assert/strict";
import { formatDate, formatRoleLabel, formatRwf, isValidEmail, truncateHash } from "./formatters";

test("formatRwf and truncateHash format numeric and hash values cleanly", () => {
  assert.equal(formatRwf(35000), "RWF 35,000");
  assert.equal(truncateHash("0123456789abcdef0123456789abcdef", 6), "012345...abcdef");
  assert.equal(truncateHash(null), "—");
});

test("isValidEmail and formatDate handle valid and invalid inputs", () => {
  assert.equal(isValidEmail("engineer@kigaliapex.rw"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(formatDate(null), "Open");
  assert.match(formatDate("2026-10-12T08:00:00.000Z"), /2026/);
  assert.equal(formatRoleLabel("BUSINESS_OWNER"), "Business Owner");
});
