import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", ".claude/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
  {
    // The document module is the portable core: it must not depend on the UI, the canvas or storage.
    files: ["src/modules/document/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@/modules/*", "@/components/*", "react", "react-dom", "konva", "react-konva", "idb"] },
      ],
    },
  },
]);
