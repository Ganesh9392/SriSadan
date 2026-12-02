import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { AccountPage } from "@/components/account-page";
export const Route = createFileRoute("/forgot-password")({
  head: () =>
    appHead("Forgot password", "Verify your email code to reset your SRI SADAN password."),
  component: Page,
});
function Page() {
  return <AccountPage mode="forgot" />;
}
