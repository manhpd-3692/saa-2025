import { ForbiddenPage } from "@/components/errors/forbidden-page";
import { AdminLocaleProvider } from "@/features/admin/admin-locale-provider";
import { loadAdminReport } from "@/features/admin/load-admin-report";
import { ReportNavigationProvider } from "@/features/admin/report-navigation";
import { CampaignSettingsPanel } from "@/features/campaigns/campaign-settings-panel";
import { CAMPAIGN_PATHS, type CampaignRow } from "@/features/campaigns/campaigns-api";

// The admin layout drops this segment for non-admins (Forbidden page instead),
// so it cannot be validated for instant navigation; every admin page needs this.
export const instant = false;

/**
 * F012 A1 Admin - Setting `/admin/settings` (Figma 820:10492): every heart-boost campaign newest
 * start first, read from Go on the server (no-store, 5 s); add, edit and delete run from the
 * browser against Go and refresh this read. A 403 renders the Forbidden page; any other failure
 * shows the error with Retry (DEC-001). Go's RequireAdmin is the protection (BR-006, FR-601).
 */
export default async function AdminSettingsPage() {
  const result = await loadAdminReport<CampaignRow[]>(CAMPAIGN_PATHS.list, "/admin/settings");
  if ("forbidden" in result) {
    return (
      <div className="relative">
        <ForbiddenPage />
      </div>
    );
  }
  return (
    <AdminLocaleProvider extraNamespaces={["campaigns"]}>
      <ReportNavigationProvider>
        <CampaignSettingsPanel campaigns={"data" in result ? result.data : null} />
      </ReportNavigationProvider>
    </AdminLocaleProvider>
  );
}
