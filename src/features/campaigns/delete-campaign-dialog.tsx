"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { loginHref } from "@/features/admin/admin-call-failure";
import { useLocale } from "@/i18n/locale-provider";
import { goApiBrowser } from "@/lib/api/go-api-browser";
import { CampaignDialogFrame } from "./campaign-dialog-frame";
import { CAMPAIGN_PATHS, runCampaignWrite, type CampaignRow } from "./campaigns-api";

const BUTTON = "h-[52px] rounded-control text-base font-medium disabled:cursor-wait disabled:opacity-60";

/**
 * "Popup delete campaign" (Figma 1760:8926, FR-404, US004): names the campaign before anything is
 * removed; focus starts on Cancel. Confirm shows a busy state with both buttons disabled; success
 * closes it and the list refreshes; a campaign another admin already deleted closes it with
 * DEC-002; 401 → Login, 403 → the Forbidden page; any other failure keeps it open with "Could not
 * delete, try again" (E13). Hearts keep their weight either way (BR-005, Go).
 */
export function DeleteCampaignDialog({ campaign, onClose, onDeleted, onGone }: {
  campaign: CampaignRow;
  onClose: () => void;
  onDeleted: () => void;
  onGone: () => void;
}) {
  const { t } = useLocale();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setDeleting(true);
    setFailed(false);
    const outcome = await runCampaignWrite(() => goApiBrowser(CAMPAIGN_PATHS.item(campaign.id), { method: "DELETE" }));
    busy.current = false;
    setDeleting(false);
    if (outcome.kind === "done") onDeleted();
    else if (outcome.kind === "gone") onGone();
    else if (outcome.kind === "sign-in") router.push(loginHref(window.location.pathname + window.location.search));
    else if (outcome.kind === "forbidden") router.refresh();
    else setFailed(true);
  }

  return (
    <CampaignDialogFrame
      role="alertdialog"
      labelledBy="delete-campaign-title"
      describedBy="delete-campaign-message"
      dismissible={!deleting}
      onDismiss={onClose}
      className="w-[480px] rounded-2xl bg-menu px-8 py-10"
      testId="delete-campaign-dialog"
    >
      <h2 id="delete-campaign-title" className="text-center text-2xl leading-8 text-white">{t("campaigns.delete.title")}</h2>
      {/* Spacing measured on Figma 1760:8926 (480×336 with a two-line name): body text at y 115, name at 153, 33 px lines. */}
      <div id="delete-campaign-message" className="mt-[39px]">
        <p className="text-sm leading-5 text-white">{t("campaigns.delete.message")}</p>
        <p className="mt-4 break-words text-[22px] leading-[33px] text-primary" data-testid="delete-campaign-name">{campaign.name}</p>
      </div>
      {failed && (
        <p role="alert" data-testid="delete-campaign-failed" className="mt-4 text-sm text-compose-link">{t("campaigns.delete.failed")}</p>
      )}
      <div className="mt-[31px] grid grid-cols-2 gap-6">
        <button
          type="button"
          onClick={() => void confirm()}
          disabled={deleting}
          aria-busy={deleting}
          data-testid="delete-campaign-confirm"
          className={`${BUTTON} bg-danger text-white hover:brightness-110`}
        >
          {deleting ? t("campaigns.delete.busy") : t("campaigns.delete.confirm")}
        </button>
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          disabled={deleting}
          className={`${BUTTON} border border-primary-border bg-[#1b1f1d] text-white hover:bg-primary-soft`}
        >
          {t("campaigns.delete.cancel")}
        </button>
      </div>
    </CampaignDialogFrame>
  );
}
