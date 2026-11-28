"use client";

import { useRef, useState } from "react";
import { AdminLoadError } from "@/features/admin/admin-report-states";
import { ReportBusyRegion, useReportNavigation } from "@/features/admin/report-navigation";
import { useLocale } from "@/i18n/locale-provider";
import { CampaignFormModal } from "./campaign-form-modal";
import { CampaignTable } from "./campaign-table";
import type { CampaignRow } from "./campaigns-api";
import { DeleteCampaignDialog } from "./delete-campaign-dialog";

type OpenDialog = { kind: "add" } | { kind: "edit"; campaign: CampaignRow } | { kind: "delete"; campaign: CampaignRow };

/**
 * Admin - Setting (Figma 820:10492, SCR-admin-campaign-settings): title, Add Campaign, the table
 * (or the load error with Retry, DEC-001) and one overlay at a time — the form or the delete
 * popup. A save or delete re-reads the list on the server (`router.refresh()`, FR-401); a
 * campaign another admin deleted shows "no longer exists" and refreshes too (DEC-002). Focus
 * returns to the button that opened the overlay, or to Add Campaign when its row is gone.
 */
export function CampaignSettingsPanel({ campaigns }: { campaigns: CampaignRow[] | null }) {
  const { t } = useLocale();
  const { reload } = useReportNavigation();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [gone, setGone] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  function open(next: OpenDialog, trigger: HTMLElement | null) {
    opener.current = trigger;
    setGone(false);
    setDialog(next);
  }

  /**
   * Focus moves to its target before the overlay unmounts, in the same event, so it never rests
   * on the page body in between (tester note). A row that is about to disappear (deleted here or
   * elsewhere) hands focus to Add Campaign instead.
   */
  function close(rowGoes = false) {
    const target = !rowGoes && opener.current?.isConnected ? opener.current : addButton.current;
    target?.focus();
    setDialog(null);
  }

  const changed = (rowGoes = false) => {
    close(rowGoes);
    reload();
  };
  const vanished = () => {
    close(true);
    setGone(true);
    reload();
  };

  return (
    <section className="px-20 pb-16 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-5xl font-light leading-[52px] text-on-primary">{t("campaigns.title")}</h1>
        <button
          ref={addButton}
          type="button"
          data-testid="add-campaign"
          onClick={(event) => open({ kind: "add" }, event.currentTarget)}
          className="h-[52px] rounded-control bg-primary px-4 text-lg font-medium text-on-primary hover:bg-primary-hover"
        >
          {t("campaigns.add")}
        </button>
      </div>
      {gone && (
        <p role="status" data-testid="campaign-gone" className="mt-4 rounded-panel bg-menu px-4 py-3 text-sm text-notice-warning">
          {t("campaigns.gone")}
        </p>
      )}
      <div className="mt-4">
        {campaigns ? (
          <ReportBusyRegion>
            <CampaignTable
              campaigns={campaigns}
              onEdit={(campaign, trigger) => open({ kind: "edit", campaign }, trigger)}
              onDelete={(campaign, trigger) => open({ kind: "delete", campaign }, trigger)}
            />
          </ReportBusyRegion>
        ) : (
          <AdminLoadError />
        )}
      </div>
      {dialog && dialog.kind !== "delete" && (
        <CampaignFormModal campaign={dialog.kind === "edit" ? dialog.campaign : null} onClose={() => close()} onSaved={() => changed()} onGone={vanished} />
      )}
      {dialog?.kind === "delete" && (
        <DeleteCampaignDialog campaign={dialog.campaign} onClose={() => close()} onDeleted={() => changed(true)} onGone={vanished} />
      )}
    </section>
  );
}
