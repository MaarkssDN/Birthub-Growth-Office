import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    testTimeout: 20000,
    // ABS06-T05: cobertura medida sobre o código-fonte (os pacotes @bgo/*
    // exportam ./src/index.ts, então os testes instrumentam o src direto).
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
      include: ["apps/*/src/**/*.ts", "packages/*/src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/dist/**", "**/*.d.ts"],
      reportsDirectory: "./coverage",
    },
  },
  resolve: {
    conditions: ["import", "module", "default"],
  },
});
