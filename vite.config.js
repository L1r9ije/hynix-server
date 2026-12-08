import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import obfuscatorPlugin from "vite-plugin-javascript-obfuscator";

export default defineConfig({
  plugins: [
    react(),
    obfuscatorPlugin({
      options: {
        compact: true,
        controlFlowFlattening: true,
        controlFlowFlatteningThreshold: 0.4,
        deadCodeInjection: false,
        stringArray: true,
        stringArrayEncoding: ["base64"],
        stringArrayThreshold: 0.75,
        rotateStringArray: true,
        shuffleStringArray: true,
        selfDefending: true,
        disableConsoleOutput: false,
        identifierNamesGenerator: "hexadecimal",
        renameGlobals: false,
        transformObjectKeys: true,
        unicodeEscapeSequence: false,
      },
    }),
  ],
  base: "./",
  css: {
    postcss: "./postcss.config.cjs",
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    minify: "esbuild",
  },
});
