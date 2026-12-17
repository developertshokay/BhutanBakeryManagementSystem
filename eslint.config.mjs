import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const restrictedDbImports = {
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        {
          group: ["@/server/db/system", "**/db/system"],
          message:
            "The system DB bypasses tenant isolation. Use withTenant() from @/server/db/tenant, or put platform-level code in src/server/{auth,platform,admin}.",
        },
        {
          group: ["@/server/db/pools", "**/db/pools"],
          importNames: ["getSystemDb", "getAppDb"],
          message: "Use withTenant() from @/server/db/tenant instead.",
        },
      ],
    },
  ],
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/server/auth/**", "src/server/platform/**", "src/server/admin/**", "src/server/db/**"],
    rules: restrictedDbImports,
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
