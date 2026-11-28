"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { CloseIcon } from "@/components/shell/shell-icons";
import { loginHref } from "@/features/admin/admin-call-failure";
import { useLocale } from "@/i18n/locale-provider";
import { goApiBrowser } from "@/lib/api/go-api-browser";
import { CampaignDialogFrame } from "./campaign-dialog-frame";
import { FieldLabel, FieldMessage, INPUT_ID } from "./campaign-form-field-parts";
import {
  CAMPAIGN_FIELDS, checkCampaignForm, MULTIPLIER_DEFAULT, MULTIPLIER_MAX, MULTIPLIER_MIN,
  type CampaignField, type CampaignFieldErrors, type CampaignFormValues,
} from "./campaign-form-rules";
import { formatCampaignTime, parseDisplayedMinute } from "./campaign-local-time";
import { CAMPAIGN_PATHS, runCampaignWrite, type CampaignRow } from "./campaigns-api";
import { DateTimeField, FIELD_CLASS } from "./date-time-field";

const VALUE_FIELD: Record<keyof CampaignFormValues, CampaignField> = { name: "name", start: "startsAt", end: "endsAt", multiplier: "multiplier" };

function initialValues(campaign: CampaignRow | null): CampaignFormValues {
  if (!campaign) return { name: "", start: "", end: "", multiplier: String(MULTIPLIER_DEFAULT) };
  return { name: campaign.name, start: formatCampaignTime(campaign.startsAt), end: formatCampaignTime(campaign.endsAt), multiplier: String(campaign.multiplier) };
}

/**
 * Add / Edit Campaign (Figma 820:11445, 832:12113, 832:12299; FR-201..203, FR-401..403, SM-001):
 * name, start, end and the heart multiplier (2–10, preset 2; G14 — the design has no place for
 * it, so it sits under the dates). Save checks the form, then Go checks it again (FR-602): wrong
 * fields keep the form open with their messages; a deleted campaign closes it with DEC-002;
 * 401 → Login, 403 → the Forbidden page; any other failure keeps the values with "Could not
 * save". While saving everything is disabled, so a double click saves once. Cancel, the close
 * icon or Escape discards the typed values.
 */
export function CampaignFormModal({ campaign, onClose, onSaved, onGone }: {
  /** null: Add; a row: Edit with its current values. */
  campaign: CampaignRow | null;
  onClose: () => void;
  onSaved: () => void;
  onGone: () => void;
}) {
  const { t } = useLocale();
  const router = useRouter();
  const [values, setValues] = useState(() => initialValues(campaign));
  const [errors, setErrors] = useState<CampaignFieldErrors>({});
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const titleKey = campaign ? "campaigns.form.editTitle" : "campaigns.form.addTitle";

  function update(key: keyof CampaignFormValues, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [VALUE_FIELD[key]]: undefined }));
    setFailed(false);
  }

  function showErrors(next: CampaignFieldErrors) {
    setErrors(next);
    const first = CAMPAIGN_FIELDS.find((field) => next[field]);
    // After the re-render that enables the fields again (a 422 arrives while they are disabled).
    if (first) requestAnimationFrame(() => document.getElementById(INPUT_ID[first])?.focus());
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    const { errors: found, body } = checkCampaignForm(values);
    if (!body) return showErrors(found);
    busy.current = true;
    setSaving(true);
    setFailed(false);
    const outcome = await runCampaignWrite(() =>
      goApiBrowser(campaign ? CAMPAIGN_PATHS.item(campaign.id) : CAMPAIGN_PATHS.list, { method: campaign ? "PATCH" : "POST", body }),
    );
    busy.current = false;
    setSaving(false);
    if (outcome.kind === "done") onSaved();
    else if (outcome.kind === "fields") showErrors(outcome.errors);
    else if (outcome.kind === "gone") onGone();
    else if (outcome.kind === "sign-in") router.push(loginHref(window.location.pathname + window.location.search));
    else if (outcome.kind === "forbidden") router.refresh();
    else setFailed(true);
  }

  const message = (field: CampaignField) => <FieldMessage field={field} code={errors[field]} />;
  const describedBy = (field: CampaignField) => (errors[field] ? `${INPUT_ID[field]}-error` : undefined);
  const border = (field: CampaignField) => (errors[field] ? "border-danger" : "border-white");

  return (
    <CampaignDialogFrame labelledBy="campaign-form-title" dismissible={!saving} onDismiss={onClose} className="w-[560px] rounded-2xl bg-menu p-10" testId="campaign-form">
      <h2 id="campaign-form-title" className="text-center text-2xl leading-8 text-white">{t(titleKey)}</h2>
      <button
        type="button"
        onClick={onClose}
        disabled={saving}
        aria-label={t("campaigns.form.close")}
        className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-control text-white/70 hover:bg-primary-soft hover:text-white"
      >
        <CloseIcon size={20} />
      </button>
      <form noValidate onSubmit={submit} className="mt-6 flex flex-col gap-6" aria-busy={saving}>
        <div>
          <FieldLabel htmlFor={INPUT_ID.name}>{t("campaigns.form.name")}</FieldLabel>
          <input
            id={INPUT_ID.name}
            data-autofocus
            type="text"
            autoComplete="off"
            value={values.name}
            placeholder={t("campaigns.form.name")}
            disabled={saving}
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy("name")}
            onChange={(event) => update("name", event.target.value)}
            className={`${FIELD_CLASS} ${border("name")}`}
          />
          {message("name")}
        </div>
        <div className="grid grid-cols-2 gap-[17px]">
          {(["startsAt", "endsAt"] as const).map((field) => {
            const key = field === "startsAt" ? "start" : "end";
            return (
              <div key={field}>
                <FieldLabel htmlFor={INPUT_ID[field]}>{t(`campaigns.form.${key}`)}</FieldLabel>
                <DateTimeField
                  id={INPUT_ID[field]}
                  label={t(`campaigns.form.${key}`)}
                  value={values[key]}
                  onChange={(text) => update(key, text)}
                  invalid={Boolean(errors[field])}
                  describedBy={describedBy(field)}
                  minDay={field === "endsAt" ? (parseDisplayedMinute(values.start)?.slice(0, 10) ?? null) : null}
                  defaultTime={field === "endsAt" ? "23:59" : "00:00"}
                  dialogLabel={t(`campaigns.picker.${key}Dialog`)}
                  disabled={saving}
                />
                {message(field)}
              </div>
            );
          })}
        </div>
        <div>
          <FieldLabel htmlFor={INPUT_ID.multiplier}>{t("campaigns.form.multiplier")}</FieldLabel>
          <div className="flex items-center gap-4">
            <input
              id={INPUT_ID.multiplier}
              type="number"
              inputMode="numeric"
              min={MULTIPLIER_MIN}
              max={MULTIPLIER_MAX}
              step={1}
              value={values.multiplier}
              disabled={saving}
              aria-required="true"
              aria-invalid={Boolean(errors.multiplier)}
              aria-describedby={[describedBy("multiplier"), "campaign-multiplier-hint"].filter(Boolean).join(" ")}
              onChange={(event) => update("multiplier", event.target.value)}
              className={`${FIELD_CLASS} max-w-[231px] ${border("multiplier")}`}
            />
            <span id="campaign-multiplier-hint" className="text-sm text-compose-muted">{t("campaigns.form.multiplierHint")}</span>
          </div>
          {message("multiplier")}
        </div>
        {failed && (
          <p role="alert" data-testid="campaign-form-failed" className="-mt-2 text-sm text-compose-link">{t("campaigns.form.saveFailed")}</p>
        )}
        <div className="flex gap-6">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-[52px] rounded-control border border-primary-border bg-[#1b1f1d] px-4 text-base font-medium text-white hover:bg-primary-soft disabled:opacity-60"
          >
            {t("campaigns.form.cancel")}
          </button>
          <button
            type="submit"
            disabled={saving}
            aria-busy={saving}
            data-testid="campaign-form-submit"
            className="h-[52px] flex-1 rounded-control bg-primary px-4 text-base font-medium text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60"
          >
            {saving ? t("campaigns.form.saving") : t(campaign ? "campaigns.form.submitEdit" : "campaigns.form.submitAdd")}
          </button>
        </div>
      </form>
    </CampaignDialogFrame>
  );
}
