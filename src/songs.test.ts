import { expect, test } from "vitest";
import { syncOf, type Song } from "./songs";

const song: Song = { videoId: "a", title: "T", artist: "A", lines: [], offset: 0, best: 0 };
const entry = { video: "a", exact: true };

test("calage : sûr à la main, probable à durée égale, inconnu avec une autre vidéo", () => {
  expect(syncOf(entry)).toBe("probable");
  expect(syncOf(entry, song)).toBe("probable");
  expect(syncOf(entry, { ...song, saved: 1 })).toBe("sûr");
  expect(syncOf({ ...entry, sync: {} })).toBe("sûr");
  expect(syncOf(entry, { ...song, videoId: "b" })).toBeUndefined();
  expect(syncOf({ video: "a" }, song)).toBeUndefined();
});
