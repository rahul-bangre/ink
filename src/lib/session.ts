export type ReadOutcome =
  | { status: "unchanged" }
  | { status: "missing" }
  | { status: "changed"; content: string; version: string };

export type SaveOutcome = { status: "saved"; version: string } | { status: "conflict" } | { status: "missing" };

export interface StoredPage {
  path: string;
  version: string;
}

export interface PageStore {
  read(path: string, known: string | null): Promise<ReadOutcome>;
  save(path: string, content: string, expected: string): Promise<SaveOutcome>;
  createBeside(path: string, label: string, content: string): Promise<StoredPage>;
}

export interface PageCanvas {
  signature(): string;
  content(): string;
  isMidGesture(): boolean;
  replace(content: string): void;
}

export type SaveStatus = "saved" | "saving" | "failed";

export interface SessionEvents {
  onStatus(status: SaveStatus, error?: unknown): void;
  onReloaded(): void;
  onKeptBoth(original: string, mine: string): void;
  onGone(path: string): void;
}

export const SAVE_DELAY_MS = 800;
export const RETRY_DELAY_MS = 3000;
export const RECHECK_DELAY_MS = 500;

type DiskCheck = "first" | "confirming-missing";

export class PageSession {
  private savedSignature: string;
  private queue: Promise<unknown> = Promise.resolve();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private recheckTimer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;

  constructor(
    private page: StoredPage,
    private readonly canvas: PageCanvas,
    private readonly store: PageStore,
    private readonly events: SessionEvents,
  ) {
    this.savedSignature = canvas.signature();
  }

  get path() {
    return this.page.path;
  }

  edited() {
    if (!this.closed) this.saveTimer ??= setTimeout(() => void this.flush(), SAVE_DELAY_MS);
  }

  flush(): Promise<boolean> {
    return this.enqueue(() => this.saveUnsavedStrokes());
  }

  checkDisk(): Promise<void> {
    return this.enqueue(() => this.takeOutsideChanges("first"));
  }

  relocate(move: (path: string) => Promise<string>): Promise<boolean> {
    return this.enqueue(async () => {
      if (!(await this.saveUnsavedStrokes())) return false;
      this.page = { ...this.page, path: await move(this.page.path) };
      return true;
    });
  }

  async close(): Promise<boolean> {
    return this.enqueue(async () => {
      while (this.hasUnsavedStrokes()) if (!(await this.saveUnsavedStrokes())) return false;
      this.stop();
      return true;
    });
  }

  discard(remove: (path: string) => Promise<void>): Promise<void> {
    return this.enqueue(async () => {
      await remove(this.page.path);
      this.stop();
    });
  }

  private stop() {
    this.closed = true;
    clearTimeout(this.saveTimer);
    clearTimeout(this.recheckTimer);
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job);
    this.queue = run.catch(() => {});
    return run;
  }

  private hasUnsavedStrokes() {
    return !this.closed && this.canvas.signature() !== this.savedSignature;
  }

  private async saveUnsavedStrokes(): Promise<boolean> {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.hasUnsavedStrokes()) return true;
    const signature = this.canvas.signature();
    const content = this.canvas.content();
    this.events.onStatus("saving");
    try {
      const outcome = await this.store.save(this.page.path, content, this.page.version);
      if (outcome.status === "saved") {
        this.page = { ...this.page, version: outcome.version };
      } else {
        await this.keepBoth(content, outcome.status === "conflict");
      }
    } catch (error) {
      this.saveTimer = setTimeout(() => void this.flush(), RETRY_DELAY_MS);
      this.events.onStatus("failed", error);
      return false;
    }
    this.savedSignature = signature;
    this.events.onStatus("saved");
    return true;
  }

  private async keepBoth(content: string, originalStillExists: boolean) {
    const original = this.page.path;
    this.page = await this.store.createBeside(original, originalStillExists ? "my version" : "", content);
    this.events.onKeptBoth(original, this.page.path);
  }

  private async takeOutsideChanges(check: DiskCheck): Promise<void> {
    if (this.closed) return;
    const outcome = await this.store.read(this.page.path, this.page.version);
    if (outcome.status === "unchanged") return;
    if (this.hasUnsavedStrokes()) {
      await this.saveUnsavedStrokes();
      return;
    }
    if (outcome.status === "missing") {
      if (check === "first") return this.recheckSoon("confirming-missing");
      this.stop();
      this.events.onGone(this.page.path);
      return;
    }
    if (this.canvas.isMidGesture()) return this.recheckSoon("first");
    try {
      this.canvas.replace(outcome.content);
    } catch {
      return this.recheckSoon("first");
    }
    this.page = { ...this.page, version: outcome.version };
    this.savedSignature = this.canvas.signature();
    this.events.onReloaded();
  }

  private recheckSoon(check: DiskCheck) {
    clearTimeout(this.recheckTimer);
    this.recheckTimer = setTimeout(
      () => void this.enqueue(() => this.takeOutsideChanges(check)).catch(() => {}),
      RECHECK_DELAY_MS,
    );
  }
}
