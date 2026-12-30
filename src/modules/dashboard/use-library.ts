import { useCallback, useEffect, useState } from "react";
import { toastError } from "@/components/ui/toast";
import { getStorage, type DesignSummary, type Project } from "@/modules/storage";

/** Designs and projects, reloaded after every change and whenever the tab regains focus. */
export function useLibrary() {
  const [library, setLibrary] = useState<{ designs: DesignSummary[]; projects: Project[] } | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [designs, projects] = await Promise.all([getStorage().designs.list(), getStorage().projects.list()]);
      setLibrary({ designs, projects });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the read completes
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  /** Runs a change, reports failure to the user, and shows the result. */
  const change = useCallback(
    async (action: () => Promise<unknown>) => {
      try {
        await action();
      } catch (error) {
        toastError(error);
      }
      await refresh();
    },
    [refresh],
  );

  return { library, failed, change };
}
