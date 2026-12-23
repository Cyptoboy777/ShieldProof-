import { copyFileSync, mkdirSync, cpSync } from "node:fs";
mkdirSync("public", { recursive: true });
copyFileSync(
  "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
  "public/pdf.worker.min.mjs",
);
cpSync("node_modules/pdfjs-dist/standard_fonts", "public/pdf-fonts", {
  recursive: true,
});
cpSync("node_modules/pdfjs-dist/cmaps", "public/pdf-cmaps", {
  recursive: true,
});
