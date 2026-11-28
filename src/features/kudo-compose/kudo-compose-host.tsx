"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useShellActions, type ShellActionPayload } from "@/components/shell/shell-actions-context";
import type { Dictionary } from "@/i18n/load-dictionary";
import type { Locale } from "@/i18n/locale-config";
import { LocaleProvider, useLocale } from "@/i18n/locale-provider";
import { createComposeWindowOpener } from "./compose-window-opener";
import type { ComposeMode } from "./kudo-compose-form-state";
import type { KudoComposeModal as ComposeModalComponent } from "./kudo-compose-modal";
import { useComposeEntryPrefetch } from "./use-compose-entry-prefetch";

type ComposeModal = typeof ComposeModalComponent;

// The editor (Tiptap) and the whole form stay out of the page bundle. The window mounts only once
// its chunk is loaded: no Suspense fallback, whose 300 ms reveal throttle let the window appear
// (and take focus) well after the click (P14, FAB flake). A failed load leaves the import retryable.
const loadComposeModal = (): Promise<ComposeModal> => import("./kudo-compose-modal").then((m) => m.KudoComposeModal);
const prefetchComposeModal = () => void loadComposeModal().catch(() => undefined);

/** `?editKudo=<id>` on any full-shell page opens the author's kudo for editing (FR-102). */
export const EDIT_KUDO_PARAM = "editKudo";
const KUDO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOAST_MS = 4000;
const NOTICE = "fixed bottom-10 left-1/2 z-40 -translate-x-1/2 rounded-panel px-6 py-3 text-base font-bold shadow-glow";

/**
 * Opens the edit form from the URL once. The parameter is dropped only when the window is open,
 * so a window that fails to load keeps the deep link for its Retry or a reload (P14 review W2).
 */
function EditKudoLink({ onOpen, opened }: { onOpen: (payload: ShellActionPayload) => void; opened: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const kudoId = params.get(EDIT_KUDO_PARAM);
  const requested = useRef<string | null>(null);

  useEffect(() => {
    const valid = kudoId !== null && KUDO_ID.test(kudoId);
    // Once the parameter is gone, the same id may be requested again later in the session.
    if (kudoId === null) requested.current = null;
    if (valid && requested.current !== kudoId) {
      requested.current = kudoId;
      onOpen({ kudoId });
    }
    if (kudoId === null || (valid && !opened)) return;
    const rest = new URLSearchParams(params.toString());
    rest.delete(EDIT_KUDO_PARAM);
    router.replace(rest.size > 0 ? `${pathname}?${rest}` : pathname, { scroll: false });
  }, [kudoId, opened, params, pathname, router, onOpen]);
  return null;
}

function ComposeController() {
  const actions = useShellActions();
  const router = useRouter();
  const { t } = useLocale();
  const [mode, setMode] = useState<ComposeMode | null>(null);
  const [Modal, setModal] = useState<ComposeModal | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const wasOpen = useRef(false);
  // An open window is never replaced (typed input would be lost); a new one mounts fresh.
  const [opener] = useState(() =>
    createComposeWindowOpener<ComposeModal, HTMLElement>({
      load: loadComposeModal,
      captureOpener: () => (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null),
      onLoaded: (component, payload) => {
        setLoadFailed(false);
        setModal(() => component);
        setMode(
          (current) =>
            current ?? (payload?.kudoId ? { kind: "edit", kudoId: payload.kudoId } : { kind: "create", recipient: payload?.receiver }),
        );
      },
      onFailed: (error) => {
        console.error("write-kudo window failed to load", error);
        setLoadFailed(true);
      },
    }),
  );
  const open = opener.open;

  useComposeEntryPrefetch(prefetchComposeModal);

  // Reviewer W5 (WAI-ARIA dialog): closing gives focus back to the control that opened the window.
  useEffect(() => {
    if (mode !== null) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const target = opener.closed();
    if (target?.isConnected) target.focus();
  }, [mode, opener]);

  const register = actions?.registerAction;
  useEffect(
    () =>
      register?.("compose", (payload) => {
        setToast(null);
        void open(payload);
      }),
    [register, open],
  );

  // D005 / F001 SC-007: no language switch while the form is open.
  const lockLocale = actions?.setLocaleLocked;
  useEffect(() => {
    lockLocale?.(mode !== null);
    return () => lockLocale?.(false);
  }, [mode, lockLocale]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function saved() {
    setToast(mode?.kind === "edit" ? "kudo-compose.success.edit" : "kudo-compose.success.create");
    setMode(null);
    router.refresh(); // pages showing kudos re-read them from Go (FR-401)
  }

  return (
    <>
      <Suspense fallback={null}>
        <EditKudoLink onOpen={open} opened={mode !== null} />
      </Suspense>
      {mode && Modal && <Modal mode={mode} onClose={() => setMode(null)} onSaved={saved} />}
      {loadFailed && (
        <div role="alert" data-testid="compose-load-error" className={`${NOTICE} flex items-center gap-4 bg-menu text-white`}>
          <span>{t("kudo-compose.windowLoadFailed")}</span>
          <button type="button" onClick={() => void opener.retry()} className="rounded-control bg-primary px-4 py-2 text-on-primary">
            {t("common.retry")}
          </button>
          <button type="button" onClick={() => setLoadFailed(false)} className="rounded-control border border-primary-border px-4 py-2">
            {t("common.close")}
          </button>
        </div>
      )}
      {toast && (
        <p role="status" className={`${NOTICE} bg-primary text-on-primary`}>
          {t(toast)}
        </p>
      )}
    </>
  );
}

/**
 * F005 entry in the full shell (FR-101): registers the FAB "Viết KUDOS" action
 * (and the edit opener other features call with a kudo id), mounts the
 * lazily-loaded window and shows the success notice, or the load error with
 * Retry. Carries its own dictionary (`common` + `kudo-compose`) so the root
 * layout stays small.
 */
export function KudoComposeHost({ locale, dictionary }: { locale: Locale; dictionary: Dictionary }) {
  return (
    <LocaleProvider locale={locale} dictionary={dictionary}>
      <ComposeController />
    </LocaleProvider>
  );
}
