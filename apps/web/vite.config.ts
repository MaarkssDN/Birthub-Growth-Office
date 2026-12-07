import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// GENESIS G02: VITE_API_URL era documentada no .env.example mas nunca lida.
// Agora o proxy de dev usa VITE_API_URL (default: loopback 127.0.0.1:4181).
// O alvo DEVE ser loopback: qualquer outro host é recusado na largada.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_API_URL ?? "http://127.0.0.1:4181";
  let apiHost = "";
  try {
    apiHost = new URL(apiTarget).hostname;
  } catch {
    throw new Error(`VITE_API_URL inválida: ${apiTarget}`);
  }
  if (apiHost !== "127.0.0.1" && apiHost !== "localhost" && apiHost !== "::1") {
    throw new Error(`VITE_API_URL deve apontar para loopback (127.0.0.1/localhost); recebido: ${apiTarget}`);
  }
  return {
    plugins: [react()],
    server: {
      host: "127.0.0.1",
      port: 4180,
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: "dist",
      sourcemap: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules/three/")) return "three-core";
            if (
              id.includes("node_modules/@react-three/") ||
              id.includes("node_modules/three-stdlib/") ||
              id.includes("node_modules/maath/") ||
              id.includes("node_modules/meshline/")
            ) {
              return "three-ecosystem";
            }
            return undefined;
          },
        },
      },
    },
  };
});
