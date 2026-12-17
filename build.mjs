import { readFile, writeFile, mkdir, copyFile, readdir, lstat } from "node:fs/promises";

function origin(variable) {
  const value = process.env[variable];
  if (!value) return "";
  const url = new URL(value);
  if (url.protocol !== "https:" || (value !== url.origin && value !== url.origin + "/")) {
    throw new Error(variable + " must be an HTTPS origin with no path or credentials");
  }
  return url.origin;
}

const api = origin("SIITS_API_ORIGIN");
const site = origin("SIITS_SITE_ORIGIN");
if (process.env.CONTEXT === "production" && (!api || !site)) {
  throw new Error("Production Netlify builds require SIITS_API_ORIGIN and SIITS_SITE_ORIGIN");
}
const output = new URL("./dist/", import.meta.url);
const assets = ["styles.css", "app.js", "hero-mesh.mjs", "scene-models.mjs", "hero-headset.svg", "focus-visuals.svg", "logo.webp", "logo-light.png", "share.jpg"];
const publicFiles = new Set([...assets, "index.html", "robots.txt", "sitemap.xml", "_redirects"]);
await mkdir(output, { recursive: true });
if ((await lstat(new URL("./dist", import.meta.url))).isSymbolicLink()) {
  throw new Error("The publish directory must not be a symbolic link");
}
for (const entry of await readdir(output, { withFileTypes: true })) {
  if (!publicFiles.has(entry.name) || !entry.isFile()) {
    throw new Error("Unexpected item in dist. Use a clean publish directory for the build.");
  }
}
for (const name of assets) {
  await copyFile(new URL(name, import.meta.url), new URL(name, output));
}
let html = await readFile(new URL("./index.html", import.meta.url), "utf8");
if (!api) html = html.replace("<body>", "<body data-static-preview>");
if (site) {
  html = html.replace("</head>", [
    '<link rel="canonical" href="' + site + '/">',
    '<meta property="og:url" content="' + site + '/">',
    '<meta property="og:image" content="' + site + '/share.jpg">',
    '<meta property="og:image:alt" content="SIITS conference logo">',
    "</head>"
  ].join("\n"));
}
await writeFile(new URL("index.html", output), html);
const robots = await readFile(new URL("./robots.txt", import.meta.url), "utf8");
await writeFile(new URL("robots.txt", output), robots + (site ? "Sitemap: " + site + "/sitemap.xml\n" : ""));
await writeFile(new URL("sitemap.xml", output), '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
  + (site ? "<url><loc>" + site + "/</loc></url>" : "") + "</urlset>\n");
const routes = ["/api/availability", "/api/rsvps", "/api/proposals"];
await writeFile(new URL("_redirects", output), api ? routes.map(path => `${path} ${api}${path} 200\n`).join("") : "");
console.log("Built Netlify output in dist");
