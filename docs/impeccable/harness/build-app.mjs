import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const esbuild = require("/home/user/birthub-growth-office/node_modules/.pnpm/esbuild@0.25.12/node_modules/esbuild");
await esbuild.build({
  entryPoints: ["/tmp/verify-src/entry-app.tsx"],
  bundle: true, format: "esm", platform: "node", outfile: "/tmp/verify/bundle-app.mjs",
  jsx: "automatic", loader: { ".css": "empty" },
  nodePaths: ["/home/user/birthub-growth-office/apps/web/node_modules"],
  define: { "process.env.NODE_ENV": '"development"' },
  logLevel: "warning",
});
console.log("bundle ok");
