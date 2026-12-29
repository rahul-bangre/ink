import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PageSession, RECHECK_DELAY_MS, RETRY_DELAY_MS, SAVE_DELAY_MS, type PageStore } from "./session";

const PAGE = "ai/KV cache";

class Disk implements PageStore {
  files = new Map<string, string>([[PAGE, "original"]]);
  writes = 0;
  failing = false;
  duringSave: () => void = () => {};

  async read(path: string, known: string | null) {
    const content = this.files.get(path);
    if (content === undefined) return { status: "missing" } as const;
    return content === known ? ({ status: "unchanged" } as const) : ({ status: "changed", content, version: content } as const);
  }
  async save(path: string, content: string, expected: string) {
    if (this.failing) throw new Error("disk full");
    const current = this.files.get(path);
    if (current === undefined) return { status: "missing" } as const;
    if (current !== expected) return { status: "conflict" } as const;
    this.files.set(path, content);
    this.writes++;
    this.duringSave();
    return { status: "saved", version: content } as const;
  }
  async createBeside(path: string, label: string, content: string) {
    const created = [path, label].filter(Boolean).join(" ");
    if (this.files.has(created)) throw new Error("would overwrite");
    this.files.set(created, content);
    return { path: created, version: content };
  }
}

function open() {
  const disk = new Disk();
  const canvas = {
    drawing: "original",
    midGesture: false,
    signature: () => canvas.drawing,
    content: () => canvas.drawing,
    isMidGesture: () => canvas.midGesture,
    replace(content: string) {
      if (content === "{half") throw new Error("not a drawing");
      canvas.drawing = content;
    },
  };
  const events = { onStatus: vi.fn(), onKeptBoth: vi.fn(), onGone: vi.fn() };
  const session = new PageSession({ path: PAGE, version: "original" }, canvas, disk, events);
  const draw = (drawing: string) => {
    canvas.drawing = drawing;
    session.edited();
  };
  return { disk, canvas, events, session, draw };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("strokes reach the file shortly after drawing, even while drawing continues", async () => {
  const { disk, draw } = open();
  for (let i = 1; i <= 10; i++) {
    draw(`stroke ${i}`);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS / 8);
  }
  expect(disk.files.get(PAGE)).toMatch(/^stroke \d+$/);
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
  expect(disk.files.get(PAGE)).toBe("stroke 10");
});

test("changes that don't alter the drawing never touch the file", async () => {
  const { disk, session } = open();
  session.edited();
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
  expect(disk.writes).toBe(0);
});

test("the app's own save is not mistaken for an outside change", async () => {
  const { canvas, session, draw } = open();
  const replace = vi.spyOn(canvas, "replace");
  draw("mine");
  await session.flush();
  await session.checkDisk();
  expect(replace).not.toHaveBeenCalled();
});

test("an outside change is shown when nothing is unsaved, and isn't written back", async () => {
  const { disk, canvas, session } = open();
  disk.files.set(PAGE, "from git");
  await session.checkDisk();
  session.edited();
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
  expect(canvas.drawing).toBe("from git");
  expect(disk.writes).toBe(0);
});

test.each(["checkDisk", "flush"] as const)("unsaved strokes and an outside change are both kept (%s)", async (trigger) => {
  const { disk, canvas, session, draw, events } = open();
  draw("mine");
  disk.files.set(PAGE, "from git");
  await session[trigger]();
  expect(canvas.drawing).toBe("mine");
  expect(disk.files.get(PAGE)).toBe("from git");
  expect(disk.files.get(`${PAGE} my version`)).toBe("mine");
  expect(events.onKeptBoth).toHaveBeenCalledWith(PAGE, `${PAGE} my version`);

  draw("mine, continued");
  await session.flush();
  expect(disk.files.get(PAGE)).toBe("from git");
  expect(disk.files.get(`${PAGE} my version`)).toBe("mine, continued");
});

test("strokes drawn while a save is running are saved before the page closes", async () => {
  const { disk, session, draw } = open();
  disk.duringSave = () => {
    disk.duringSave = () => {};
    draw("second");
  };
  draw("first");
  expect(await session.close()).toBe(true);
  expect(disk.files.get(PAGE)).toBe("second");
});

test("an outside change waits until the current gesture ends", async () => {
  const { disk, canvas, session } = open();
  canvas.midGesture = true;
  disk.files.set(PAGE, "from git");
  await session.checkDisk();
  expect(canvas.drawing).toBe("original");
  canvas.midGesture = false;
  await vi.advanceTimersByTimeAsync(RECHECK_DELAY_MS);
  expect(canvas.drawing).toBe("from git");
});

test("a half-written file is ignored until it is complete", async () => {
  const { disk, canvas, session } = open();
  disk.files.set(PAGE, "{half");
  await session.checkDisk();
  expect(canvas.drawing).toBe("original");
  disk.files.set(PAGE, "complete");
  await vi.advanceTimersByTimeAsync(RECHECK_DELAY_MS);
  expect(canvas.drawing).toBe("complete");
});

test("a failed save keeps the page open and is retried", async () => {
  const { disk, session, draw, events } = open();
  disk.failing = true;
  draw("mine");
  expect(await session.close()).toBe(false);
  expect(events.onStatus).toHaveBeenLastCalledWith("failed", expect.any(Error));
  disk.failing = false;
  await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS);
  expect(disk.files.get(PAGE)).toBe("mine");
});

test("a deleted page closes only once the deletion is confirmed", async () => {
  const { disk, session, events } = open();
  disk.files.delete(PAGE);
  await session.checkDisk();
  expect(events.onGone).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(RECHECK_DELAY_MS);
  expect(events.onGone).toHaveBeenCalledWith(PAGE);
});

test("deleting a page outside doesn't lose unsaved strokes", async () => {
  const { disk, session, draw, events } = open();
  draw("mine");
  disk.files.delete(PAGE);
  await session.checkDisk();
  expect(disk.files.get(PAGE)).toBe("mine");
  expect(events.onGone).not.toHaveBeenCalled();
});

test("a rename saves first and later strokes go to the new file", async () => {
  const { disk, session, draw } = open();
  draw("mine");
  await session.relocate(async (from) => {
    disk.files.set("ai/renamed", disk.files.get(from)!);
    disk.files.delete(from);
    return "ai/renamed";
  });
  draw("mine, continued");
  await session.flush();
  expect([...disk.files]).toEqual([["ai/renamed", "mine, continued"]]);
});
