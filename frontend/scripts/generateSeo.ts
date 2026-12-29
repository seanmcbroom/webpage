import fs from "fs";
import path from "path";

import { routes } from "../src/router/routes.js";
import { DEFAULT_LOCALE, LOCALE_PREFIXES } from "../src/utils/locale-path.js";

const hostname = "https://seanmcbroom.com";
const distDir = path.resolve("./dist");

const locales = [DEFAULT_LOCALE, ...Object.keys(LOCALE_PREFIXES)];

type Messages = Record<string, string>;

function readMessages(locale: string): Messages {
  return JSON.parse(
    fs.readFileSync(path.resolve(`./locales/${locale}.json`), "utf-8")
  ) as Messages;
}

/**
 * Titles and descriptions of the static pages in each language, for the backend
 * (backend/src/seo.ts). It puts them in the HTML it serves and builds sitemap.xml, which
 * also lists the blog posts in its database.
 */
function generateSeoData() {
  const messages = Object.fromEntries(
    locales.map((locale) => [locale, readMessages(locale)])
  );

  const pages = Object.fromEntries(
    routes
      .filter((r) => !r.dynamic)
      .map((r) => {
        // Same keys as the page's useMeta()
        const key = r.path.slice(1) || "home";

        return [
          r.path,
          Object.fromEntries(
            locales.map((locale) => {
              const title = messages[locale][key];
              const description = messages[locale][`${key}-meta-description`];

              if (!title || !description) {
                throw new Error(
                  `Missing ${locale} title or description: ${key}`
                );
              }

              return [locale, { title, description }];
            })
          )
        ];
      })
  );

  const seoPath = path.join(distDir, "seo.json");
  fs.writeFileSync(
    seoPath,
    JSON.stringify({
      defaultLocale: DEFAULT_LOCALE,
      prefixes: LOCALE_PREFIXES,
      pages
    }),
    "utf-8"
  );
  console.log(`✅ SEO data generated at ${seoPath}`);
}

function generateRobots() {
  const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${hostname}/sitemap.xml
`;

  const robotsPath = path.join(distDir, "robots.txt");
  fs.writeFileSync(robotsPath, robotsTxt, "utf-8");
  console.log(`✅ robots.txt generated at ${robotsPath}`);
}

function main() {
  if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
  }
  generateSeoData();
  generateRobots();
}

main();
