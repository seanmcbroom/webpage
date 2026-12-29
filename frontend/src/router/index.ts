import { createRouter, createWebHistory, START_LOCATION } from "vue-router";
import type { RouteRecordRaw } from "vue-router";
import { routes } from "./routes.js";
import type { Component } from "vue";

import HomeView from "../views/HomeView.vue";
import AboutView from "../views/AboutView.vue";
import BlogView from "../views/BlogView.vue";
import ProjectsView from "../views/ProjectsView.vue";
import ResumeView from "../views/ResumeView.vue";
import ContactView from "../views/ContactView.vue";
import BlogPost from "../components/BlogPost.vue";
import { checkSession } from "../store/admin-session.js";
import { clientSettings } from "../store/client-settings.js";
import {
  DEFAULT_LOCALE,
  LOCALE_PREFIXES,
  localizePath,
  parsePath
} from "../utils/locale-path.js";

declare module "vue-router" {
  interface RouteMeta {
    /** Redirect to the sign-in page unless signed in */
    requiresAdmin?: boolean;
    /** Ask search engines not to index the page */
    noindex?: boolean;
    /** Has a URL in each language (utils/locale-path.ts) */
    localized?: boolean;
  }
}

const routeMap: Record<string, Component> = {
  "/": HomeView,
  "/about": AboutView,
  "/blog": BlogView,
  "/projects": ProjectsView,
  "/resume": ResumeView,
  "/contact": ContactView,
  "/posts/:slug": BlogPost
};

// The editor is loaded on demand, so it adds nothing to the public pages' bundle.
// Kept out of routes.ts, which lists the public pages (sitemap).
const PostEditor = () => import("../views/admin/AdminPostEditor.vue");

const adminRoutes: RouteRecordRaw[] = [
  {
    path: "/admin/login",
    name: "admin-login",
    component: () => import("../views/admin/AdminLogin.vue"),
    meta: { noindex: true }
  },
  {
    path: "/admin",
    name: "admin",
    component: () => import("../views/admin/AdminPosts.vue"),
    meta: { requiresAdmin: true, noindex: true }
  },
  {
    path: "/admin/posts/new",
    name: "admin-new-post",
    component: PostEditor,
    meta: { requiresAdmin: true, noindex: true }
  },
  {
    path: "/admin/posts/:slug",
    name: "admin-edit-post",
    component: PostEditor,
    meta: { requiresAdmin: true, noindex: true }
  }
];

/** Matches the public pages with or without a language: "/about", "/jp/about" */
const LANG = `/:lang(${Object.values(LOCALE_PREFIXES)
  .map((prefix) => prefix.slice(1))
  .join("|")})?`;

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...routes.map((r) => ({
      path: LANG + (r.path === "/" ? "" : r.path),
      component: routeMap[r.path],
      meta: { localized: true }
    })),
    ...adminRoutes
  ]
});

router.beforeEach(async (to) => {
  if (!to.meta.requiresAdmin) return;

  try {
    if ((await checkSession()).admin) return;
  } catch {
    // Server unreachable: the sign-in page explains
  }

  return { name: "admin-login", query: { next: to.fullPath } };
});

// Someone who prefers Japanese gets the Japanese page when they arrive. Only then, so
// links and the language menu always go where they say.
router.beforeEach((to, from) => {
  if (from !== START_LOCATION || !to.meta.localized) return;

  const locale = clientSettings.preferredLocale;

  if (parsePath(to.path).locale !== DEFAULT_LOCALE || locale === DEFAULT_LOCALE)
    return;

  return {
    path: localizePath(to.path, locale),
    query: to.query,
    hash: to.hash,
    replace: true
  };
});

const loadedPath = window.location.pathname;

router.afterEach((to) => {
  clientSettings.pageLocale = to.meta.localized
    ? parsePath(to.path).locale
    : undefined;

  // The server's canonical and language links describe the page that was loaded
  if (to.path !== loadedPath) {
    document
      .querySelectorAll('link[rel="canonical"], link[hreflang]')
      .forEach((link) => link.remove());
  }
});

router.afterEach((to) => {
  let robots = document.querySelector('meta[name="robots"]');

  if (!to.meta.noindex) {
    robots?.remove();

    return;
  }

  if (!robots) {
    robots = document.createElement("meta");
    robots.setAttribute("name", "robots");
    document.head.appendChild(robots);
  }

  robots.setAttribute("content", "noindex, nofollow");
});

export default router;
