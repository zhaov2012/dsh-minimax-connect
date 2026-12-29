import { describe, expect, it } from "vitest";
import { emptyPool, normalizePool, pickRichestAccount } from "../lib/pool.js";

describe("pool autoSelect persistence", () => {
	it("defaults to off", () => {
		expect(emptyPool().autoSelect).toBe(false);
		expect(normalizePool({}).autoSelect).toBe(false);
	});

	it("round-trips the flag and the last picked day", () => {
		const pool = normalizePool({ enabled: true, autoSelect: true, lastAutoSelectDay: "2026-12-29", accounts: [] });
		expect(pool.autoSelect).toBe(true);
		expect(pool.lastAutoSelectDay).toBe("2026-12-29");
	});

	it("ignores non-boolean flags and empty days", () => {
		const pool = normalizePool({ autoSelect: "yes", lastAutoSelectDay: "" });
		expect(pool.autoSelect).toBe(false);
		expect(pool.lastAutoSelectDay).toBeUndefined();
	});
});

describe("pickRichestAccount", () => {
	it("returns the id with the largest balance", () => {
		const entries = [{ id: "a", total: 10 }, { id: "b", total: 120.5 }, { id: "c", total: 40 }];
		expect(pickRichestAccount(entries, () => 0)).toBe("b");
	});

	it("picks randomly among accounts tied for the maximum", () => {
		const entries = [{ id: "a", total: 50 }, { id: "b", total: 50 }, { id: "c", total: 10 }];
		expect(pickRichestAccount(entries, () => 0)).toBe("a");
		expect(pickRichestAccount(entries, () => 0.99)).toBe("b");
		expect(pickRichestAccount(entries, () => 0.5)).toBe("b");
	});

	it("never picks an account with an unknown balance", () => {
		const entries = [{ id: "a", total: 5 }, { id: "b", total: undefined }, { id: "c", total: Number.NaN }];
		expect(pickRichestAccount(entries, () => 0.99)).toBe("a");
	});

	it("returns undefined when nothing is readable", () => {
		expect(pickRichestAccount([{ id: "a", total: undefined }], () => 0)).toBeUndefined();
		expect(pickRichestAccount([], () => 0)).toBeUndefined();
	});
});
