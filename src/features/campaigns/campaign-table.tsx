"use client";

import { useId } from "react";
import { fillText } from "@/features/kudos-board/kudo-board-format";
import { useLocale } from "@/i18n/locale-provider";
import { formatCampaignTime } from "./campaign-local-time";
import { CampaignRowMenu } from "./campaign-row-menu";
import { shortCampaignId, type CampaignRow } from "./campaigns-api";

/**
 * Columns of Figma 820:10492 at 1440 px: ID 60, Name 480, Time the rest, Actions 80, so Name and
 * Time start where the design puts them. The centred headers get 8 px side padding so "Thao tác"
 * stays on one line in 80 px.
 */
const COLUMNS = [
  { key: "id", width: 60, center: true },
  { key: "name", width: 480, center: false },
  { key: "time", width: undefined, center: false },
  { key: "actions", width: 80, center: true },
] as const;

/**
 * The name, one line with an ellipsis, then the multiplier as an "x{n}" tag (D001, G14 — the
 * design has no multiplier column); hovering or focusing it shows "Heart multiplier x{n}" (FR-101).
 */
function CampaignName({ name, multiplier }: { name: string; multiplier: number }) {
  const { t } = useLocale();
  const hintId = useId();
  return (
    <span tabIndex={0} aria-describedby={hintId} className="group relative flex min-w-0 items-center gap-2 rounded-control outline-offset-4 focus-visible:outline-2 focus-visible:outline-primary-border">
      <span className="min-w-0 truncate" data-testid="campaign-name">{name}</span>
      <span className="shrink-0 rounded-control border border-primary-border px-1.5 text-xs font-bold leading-5 text-primary" data-testid="campaign-multiplier">
        x{multiplier}
      </span>
      <span
        id={hintId}
        role="tooltip"
        data-testid="campaign-multiplier-hint"
        className="invisible absolute left-0 top-full z-20 mt-1.5 whitespace-nowrap rounded-control bg-white px-2.5 py-1 text-xs font-medium text-on-primary opacity-0 shadow-[0_4px_12px_rgb(0_0_0/0.3)] transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100"
      >
        {fillText(t("campaigns.multiplierHint"), { n: multiplier })}
      </span>
    </span>
  );
}

/** One time as "23/12/2025 - 10:00" in Vietnam time (FR-102, BR-007), the dash spaced as designed. */
function CampaignTime({ iso }: { iso: string }) {
  const [date, time] = formatCampaignTime(iso).split(" - ");
  return (
    <time dateTime={iso} className="whitespace-nowrap">
      {date} <span className="mx-1">-</span> {time}
    </time>
  );
}

/**
 * A1 campaign table (FR-101..103, FR-405): ID (first 8 characters, D005), Name with the
 * multiplier tag, Time (start, end), Actions; newest start first as Go answers. With no campaign
 * the body shows the empty message and Add Campaign stays (DEC-001).
 */
export function CampaignTable({ campaigns, onEdit, onDelete }: {
  campaigns: CampaignRow[];
  onEdit: (campaign: CampaignRow, trigger: HTMLElement | null) => void;
  onDelete: (campaign: CampaignRow, trigger: HTMLElement | null) => void;
}) {
  const { t } = useLocale();
  return (
    <table className="w-full table-fixed border-collapse text-sm leading-5 text-white" aria-label={t("campaigns.table")} data-testid="campaign-table">
      <colgroup>
        {COLUMNS.map((column) => (
          <col key={column.key} style={column.width ? { width: column.width } : undefined} />
        ))}
      </colgroup>
      <thead className="bg-page">
        <tr className="h-12 border-b border-divider">
          {COLUMNS.map((column, index) => (
            <th
              key={column.key}
              scope="col"
              className={`relative whitespace-nowrap font-medium ${column.center ? "px-2 text-center" : "px-3 text-left"} ${
                index > 0 ? "before:absolute before:left-0 before:top-1/2 before:h-6 before:w-px before:-translate-y-1/2 before:bg-divider" : ""
              }`}
            >
              {t(`campaigns.col.${column.key}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {campaigns.length === 0 ? (
          <tr className="bg-menu">
            <td colSpan={COLUMNS.length} className="px-6 py-12 text-center text-base" data-testid="campaigns-empty">
              {t("campaigns.empty")}
            </td>
          </tr>
        ) : (
          campaigns.map((campaign) => (
            <tr key={campaign.id} className="h-16 border-b border-divider bg-menu last:border-b-0" data-testid="campaign-row" data-campaign-id={campaign.id}>
              <td className="px-0.5 text-center">
                {/* D005: the first 8 characters, set small and monospaced to fit the 60 px column; the full id on hover. */}
                <span className="font-mono text-xs tracking-tight" title={campaign.id} data-testid="campaign-id">
                  {shortCampaignId(campaign.id)}
                </span>
              </td>
              <th scope="row" className="px-3 text-left font-normal">
                <CampaignName name={campaign.name} multiplier={campaign.multiplier} />
              </th>
              <td className="px-3" data-testid="campaign-time">
                <span className="flex gap-10">
                  <CampaignTime iso={campaign.startsAt} />
                  <span className="sr-only">{t("campaigns.until")}</span>
                  <CampaignTime iso={campaign.endsAt} />
                </span>
              </td>
              <td className="px-2">
                <CampaignRowMenu
                  name={campaign.name}
                  onEdit={(trigger) => onEdit(campaign, trigger)}
                  onDelete={(trigger) => onDelete(campaign, trigger)}
                />
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
