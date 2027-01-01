import { useEffect, useState } from "react";
import { loadAssetImage } from "@/modules/assets";

/** The decoded image, or null while it loads and if this browser does not have it. */
export function useAssetImage(assetId: string | null) {
  const [loaded, setLoaded] = useState<{ assetId: string; image: ImageBitmap | null } | null>(null);
  useEffect(() => {
    if (!assetId) return;
    let current = true;
    loadAssetImage(assetId).then(
      (image) => current && setLoaded({ assetId, image }),
      () => current && setLoaded({ assetId, image: null }),
    );
    return () => {
      current = false;
    };
  }, [assetId]);
  return loaded?.assetId === assetId ? loaded.image : null;
}
