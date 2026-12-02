import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { AccountPage } from "@/components/account-page";
export const Route = createFileRoute("/create-password")({
  head: () => appHead("Create a new password", "Choose a new password for your SRI SADAN account."),
  component: Page,
});
function Page() {
  return <AccountPage mode="create-password" />;
}
