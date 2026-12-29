import { createRouter, createWebHistory } from "vue-router";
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

declare module "vue-router" {
  interface RouteMeta {
    /** Redirect to the sign-in page unless signed in */
    requiresAdmin?: boolean;
    /** Ask search engines not to index the page */
    noindex?: boolean;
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

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...routes.map((r) => ({
      path: r.path,
      component: routeMap[r.path]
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
