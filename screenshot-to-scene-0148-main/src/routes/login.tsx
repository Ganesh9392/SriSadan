import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { AccountPage } from "@/components/account-page";
export const Route = createFileRoute("/login")({
  head: () => appHead("Log in", "Log in to your SRI SADAN resident or property owner account."),
  component: Page,
});
function Page() {
  return <AccountPage mode="login" />;
}
