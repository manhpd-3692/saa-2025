import type { ShellActionPayload } from "@/components/shell/shell-actions-context";

export interface ComposeWindowOpenerDeps<W, O> {
  /** Fetches the window component (its own lazily loaded chunk). */
  load: () => Promise<W>;
  /** What focus returns to when the window closes (the element that asked to open it). */
  captureOpener: () => O | null;
  onLoaded: (window: W, payload: ShellActionPayload | undefined) => void;
  onFailed: (error: unknown) => void;
}

export interface ComposeWindowOpener<O> {
  /** Resolves true once the window is loaded and handed to `onLoaded`, false when the load failed. */
  open: (payload?: ShellActionPayload) => Promise<boolean>;
  /** Loads the failed request again, with its payload and its opener. */
  retry: () => Promise<boolean>;
  /** The window closed: returns the opener to give focus back to, once. */
  closed: () => O | null;
}

/**
 * Opening the write-kudo window waits for its chunk (P14 review W2, W3):
 * - while a load is pending, further requests join it: the first payload and the first opener win;
 * - while the window is open, a request changes nothing (typed input is kept);
 * - a failed load keeps the request, so `retry()` (the error's Retry button) reopens the same
 *   window and focus still goes back to the original control afterwards.
 */
export function createComposeWindowOpener<W, O>(deps: ComposeWindowOpenerDeps<W, O>): ComposeWindowOpener<O> {
  let pending: Promise<boolean> | null = null;
  let failed: { payload: ShellActionPayload | undefined } | null = null;
  let opener: O | null = null;
  let open = false;

  function load(payload: ShellActionPayload | undefined): Promise<boolean> {
    failed = null;
    pending = deps.load().then(
      (window) => {
        pending = null;
        open = true;
        deps.onLoaded(window, payload);
        return true;
      },
      (error: unknown) => {
        pending = null;
        failed = { payload };
        deps.onFailed(error);
        return false;
      },
    );
    return pending;
  }

  return {
    open(payload) {
      if (open) return Promise.resolve(true);
      if (pending) return pending;
      opener = deps.captureOpener();
      return load(payload);
    },
    retry() {
      if (pending) return pending;
      return failed ? load(failed.payload) : Promise.resolve(false);
    },
    closed() {
      const target = opener;
      open = false;
      opener = null;
      return target;
    },
  };
}
