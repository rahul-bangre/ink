export interface MenuItem {
  label: string;
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  action: () => void;
}
export type MenuEntry = MenuItem | "sep";

export const ui = $state({
  toasts: [] as { id: number; text: string; tone: "plain" | "error" }[],
  menu: null as null | { x: number; y: number; items: MenuEntry[] },
});

let nextId = 1;

export function toast(text: string, tone: "plain" | "error" = "plain", ms = 3200) {
  const id = nextId++;
  ui.toasts.push({ id, text, tone });
  setTimeout(() => {
    const i = ui.toasts.findIndex((t) => t.id === id);
    if (i >= 0) ui.toasts.splice(i, 1);
  }, ms);
}

export function openMenu(e: MouseEvent | { clientX: number; clientY: number }, items: MenuEntry[]) {
  if ("preventDefault" in e) e.preventDefault();
  ui.menu = { x: e.clientX, y: e.clientY, items };
}

export function closeMenu() {
  ui.menu = null;
}

export const prefs = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem("ink:" + key);
      return v == null ? fallback : (JSON.parse(v) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem("ink:" + key, JSON.stringify(value));
    } catch (error) {
      console.warn("Could not store a preference", error);
    }
  },
};
