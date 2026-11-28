"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/i18n/locale-provider";
import { fieldMessageKey, type CampaignField } from "./campaign-form-rules";

/** The input id of each field; its message is `${id}-error` (aria-describedby, FR-402). */
export const INPUT_ID: Record<CampaignField, string> = {
  name: "campaign-name",
  startsAt: "campaign-start",
  endsAt: "campaign-end",
  multiplier: "campaign-multiplier",
};

/** A field label with the red required star of Figma 820:11445 (the star is not read out). */
export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-base font-medium leading-6 text-white">
      {children}
      <span aria-hidden="true" className="ml-0.5 align-top text-sm text-danger">*</span>
    </label>
  );
}

/** The one message of a refused field, announced and tied to its input (E09). */
export function FieldMessage({ field, code }: { field: CampaignField; code: string | undefined }) {
  const { t } = useLocale();
  if (!code) return null;
  return (
    <p id={`${INPUT_ID[field]}-error`} role="alert" className="mt-1.5 text-sm text-compose-link" data-testid={`${INPUT_ID[field]}-error`}>
      {t(fieldMessageKey(field, code))}
    </p>
  );
}
