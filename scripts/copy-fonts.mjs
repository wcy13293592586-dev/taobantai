import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const families = [
  { pkg: "noto-serif-sc", family: "Noto Serif SC" },
  { pkg: "noto-sans-sc", family: "Noto Sans SC" },
];

mkdirSync("public/fonts", { recursive: true });
copyFileSync(
  "node_modules/@fontsource-variable/noto-serif-sc/LICENSE",
  "public/fonts/OFL.txt",
);

for (const fam of families) {
  const srcDir = `node_modules/@fontsource-variable/${fam.pkg}/files`;
  const destDir = `public/fonts/${fam.pkg}`;
  mkdirSync(destDir, { recursive: true });
  for (const file of readdirSync(srcDir)) {
    if (!file.endsWith(".woff2")) continue;
    copyFileSync(path.join(srcDir, file), path.join(destDir, file));
  }
  const css = readFileSync(
    `node_modules/@fontsource-variable/${fam.pkg}/wght.css`,
    "utf8",
  );
  const rewritten = css
    .replaceAll(
      `font-family: '${fam.family} Variable';`,
      `font-family: "${fam.family}";`,
    )
    .replaceAll("url(./files/", `url(./${fam.pkg}/`)
    .replaceAll("format('woff2-variations')", "format('woff2')");
  writeFileSync(`public/fonts/${fam.pkg}.css`, rewritten);
  console.log(`wrote public/fonts/${fam.pkg}.css`);
}
