import { existsSync, readFileSync } from "node:fs";
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import starlightLinksValidator from "starlight-links-validator";
import { base, repository, site } from "./site.config.mjs";
import { visibleSidebar } from "./sidebar.mjs";

// No custom components, no layouts, no head scripts: Starlight's defaults plus one
// stylesheet and the policy below. SpecKit Atlas is offline and private, and so is its
// site: no remote fonts, scripts, images or analytics. scripts/check-dist.mjs proves
// that after every build, and the policy has the browser refuse it.

// GitHub Pages sends no header of ours, so the Content-Security-Policy travels in
// each page, as a meta element. Everything comes from the site itself; each
// exception is something a browser refused under a bare default-src 'self'.
const contentSecurityPolicy = [
  "default-src 'self'",
  // 'unsafe-inline': Starlight's inline scripts (the theme before first paint, the
  // sidebar's state). 'wasm-unsafe-eval': Pagefind's WebAssembly, when its worker
  // cannot start and the search runs on the page.
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  // The style attributes Starlight and the code blocks write (icon sizes, token colours).
  "style-src 'self' 'unsafe-inline'",
  // The icons the stylesheets hold as data: URLs.
  "img-src 'self' data:",
  // The two that default-src does not cover: no <base>, and no form that posts elsewhere.
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

// A draft build (`node scripts/collect.mjs --allow-missing`) leaves out the pages that are not
// written yet, and with them their sidebar entries. A normal build leaves no such file.
const skippedFile = new URL("./.draft-skipped.json", import.meta.url);
const skipped = existsSync(skippedFile) ? JSON.parse(readFileSync(skippedFile, "utf8")) : [];

export default defineConfig({
  site,
  base,
  trailingSlash: "always",
  integrations: [
    starlight({
      title: "SpecKit Atlas",
      description:
        "Documentation for SpecKit Atlas: a VS Code map of the relationships between your GitHub Spec Kit specs, plus a CLI and MCP server for agents and CI.",
      favicon: "/favicon.svg",
      // The policy first. Starlight puts an http-equiv meta right after the charset
      // and the viewport, before the first script and stylesheet, which is where a
      // policy has to be. One `head` key: a second would silently replace this one.
      head: [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: contentSecurityPolicy },
        },
      ],
      customCss: ["./src/styles/atlas.css"],
      social: [{ icon: "github", label: "GitHub", href: repository }],
      sidebar: visibleSidebar(skipped),
      plugins: [starlightLinksValidator()],
      expressiveCode: {
        themes: ["github-dark-dimmed", "github-light"],
        styleOverrides: { frames: { shadowColor: "transparent" } },
      },
      lastUpdated: false,
      credits: false,
      pagefind: true,
    }),
  ],
});
