import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
const require = createRequire(import.meta.url);
const esbuild = require("/home/user/birthub-growth-office/node_modules/.pnpm/esbuild@0.25.12/node_modules/esbuild");
const W = "/home/user/birthub-growth-office/apps/web/node_modules";
const real = (p) => realpathSync(`${W}/${p}`);
const fiberShim = {
  name: "fiber-shim",
  setup(b) {
    b.onResolve({ filter: /^@react-three\/fiber$/ }, (a) =>
      a.importer.includes("/apps/web/src/office/") ? { path: "/tmp/verify-3d/shim-fiber.tsx" } : { path: real("@react-three/fiber") + "/dist/react-three-fiber.cjs.js" });
    b.onResolve({ filter: /^(react|react-dom|three)(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path, { paths: [W] }) }));
  },
};
await esbuild.build({
  entryPoints: ["/tmp/verify-3d/entry.tsx"], bundle: true, format: "esm", platform: "node",
  outfile: "/tmp/verify-3d/bundle.mjs", jsx: "automatic", loader: { ".css": "empty", ".glb": "file" },
  nodePaths: [W, "/tmp/r3ft/node_modules"], plugins: [fiberShim],
  define: { "process.env.NODE_ENV": '"development"' }, logLevel: "warning",
});
console.log("bundle ok");
