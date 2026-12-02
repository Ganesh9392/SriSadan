import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { AccountPage } from "@/components/account-page";
export const Route = createFileRoute("/register")({
  head: () =>
    appHead(
      "Create an account",
      "Create a SRI SADAN account to save stays and submit booking enquiries.",
    ),
  component: Page,
});
function Page() {
  return <AccountPage mode="register" />;
}
