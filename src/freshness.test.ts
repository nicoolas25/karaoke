import { expect, test } from "vitest";
import { staleness } from "./freshness";

const now = Date.parse("2026-12-25T10:00Z");

test("signale un import en panne, puis une source qui n'avance plus", () => {
  expect(staleness({ imported: "2026-12-21", updated: "2026-12-18" }, now)).toBeUndefined();
  expect(staleness({ imported: "2026-12-14", updated: "2026-12-12" }, now)).toMatch(/import du lundi/);
  expect(staleness({ imported: "2026-12-21", updated: "2026-12-01" }, now)).toMatch(/wiki/);
});
