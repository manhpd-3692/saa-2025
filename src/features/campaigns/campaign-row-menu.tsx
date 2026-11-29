"use client";

import { CloseIcon, PencilIcon } from "@/components/shell/shell-icons";
import { useDismissablePopover } from "@/components/shell/use-dismissable-popover";
import { MoreCircleIcon } from "@/features/admin/admin-icons";
import { fillText } from "@/features/kudos-board/kudo-board-format";
import { useLocale } from "@/i18n/locale-provider";

const ITEM =
  "flex h-14 w-full items-center gap-3 whitespace-nowrap rounded-control px-4 text-base font-medium text-white hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none";

/**
 * Row Actions "⋯" (Figma "Action - Campaign" 820:11429, FR-405): exactly Edit and Delete, with
 * the shell's menu keyboard model; Escape or a click outside closes it. The trigger is handed to
 * the dialog it opens, so focus can return to it when that closes.
 */
export function CampaignRowMenu({ name, onEdit, onDelete }: {
  name: string;
  onEdit: (trigger: HTMLElement | null) => void;
  onDelete: (trigger: HTMLElement | null) => void;
}) {
  const { t } = useLocale();
  const { open, setOpen, ref } = useDismissablePopover<HTMLDivElement>({ menu: true });
  const choose = (action: typeof onEdit) => {
    setOpen(false);
    action(ref.current?.querySelector<HTMLElement>("[data-popover-trigger]") ?? null);
  };
  return (
    <div ref={ref} className="relative flex justify-center">
      <button
        type="button"
        data-popover-trigger
        data-testid="campaign-actions"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={fillText(t("campaigns.actions.open"), { name })}
        onClick={() => setOpen(!open)}
        className="rounded-full text-white hover:text-primary"
      >
        <MoreCircleIcon size={24} />
      </button>
      {open && (
        // Figma 820:11429: 163×124 = 1 px border + 5 px padding around two 56 px items.
        <div role="menu" className="absolute right-0 top-full z-30 mt-2 w-[163px] rounded-panel border border-primary-border bg-menu p-[5px]">
          <button type="button" role="menuitem" onClick={() => choose(onEdit)} className={ITEM}>
            <PencilIcon size={24} />
            {t("campaigns.actions.edit")}
          </button>
          <button type="button" role="menuitem" onClick={() => choose(onDelete)} className={ITEM}>
            <CloseIcon size={24} />
            {t("campaigns.actions.delete")}
          </button>
        </div>
      )}
    </div>
  );
}
