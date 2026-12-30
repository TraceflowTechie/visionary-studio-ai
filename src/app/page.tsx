import { Suspense } from "react";
import { Dashboard } from "@/modules/dashboard";

export default function Page() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}
