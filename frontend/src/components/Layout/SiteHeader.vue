<script setup lang="ts">
import { useIntervalFn } from "@vueuse/core";
import { computed, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { getLocaleShort } from "@/utils/i18n";
import { localizePath, parsePath } from "@/utils/locale-path";

/*
 * Name, links, clock and language. App.vue renders it once above every public page, so
 * it never moves or reloads while navigating.
 */

interface Link {
  text: string;
  href: string;
  /** Open in a new tab (external links, the resume PDF) instead of client-side navigation */
  newTab?: boolean;
}

const { t, locale } = useI18n();
const route = useRoute();

const path = (page: string) => localizePath(page, locale.value);

const links = computed<Link[]>(() => [
  { text: t("about"), href: path("/about") },
  { text: t("blog"), href: path("/blog") },
  { text: t("projects"), href: path("/projects") },
  { text: t("resume"), href: path("/resume"), newTab: true },
  { text: t("contact"), href: path("/contact") },
  { text: t("github"), href: "https://github.com/seanmcbroom", newTab: true },
  // { text: t('sourceCode'), href: 'https://github.com/seanmcbroom', target: '_blank' }
]);

const now = shallowRef(new Date());

useIntervalFn(() => (now.value = new Date()), 1000);

const time = computed(() =>
  new Intl.DateTimeFormat(locale.value, {
    timeZone: "America/Chicago",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    // CST/CDT. Japanese has no short name for it and would show "GMT-6"
    timeZoneName: getLocaleShort(locale.value) === "en" ? "short" : undefined,
  }).format(now.value),
);
</script>

<template>
  <header>
    <div class="row">
      <component
        :is="parsePath(route.path).base === '/' ? 'h1' : 'p'"
        class="name"
      >
        <RouterLink :to="path('/')">{{ t("name") }}</RouterLink>
      </component>
      <LanguageSelector />
    </div>

    <div class="row">
      <nav>
        <ul>
          <li v-for="link in links" :key="link.href">
            <a
              v-if="link.newTab"
              :href="link.href"
              target="_blank"
              rel="noopener"
              >{{ link.text }}</a
            >
            <RouterLink v-else :to="link.href">{{ link.text }}</RouterLink>
          </li>
        </ul>
      </nav>
      <p class="clock">{{ t("des-moines") }} {{ time }}</p>
    </div>
  </header>
</template>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2px 16px;
}

.name {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.25;
}

.name:lang(en) {
  font-style: italic;
  text-transform: uppercase;
}

/* Longer than the English name; keeps the language menu beside it on phones */
@media (max-width: 440px) {
  .name:lang(ja) {
    font-size: 21px;
  }
}

.name a {
  color: var(--color-regal-blue);
  text-decoration: none;
}

/* Small enough for the links and clock to share a line */
nav,
.clock {
  font-size: 15px;
}

ul {
  display: flex;
  flex-wrap: wrap;
}

li + li::before {
  content: "//" / "";
  margin: 0 5px;
  color: var(--color-muted);
}

/* The page you're on */
nav a[aria-current="page"] {
  color: var(--color-text);
  text-decoration: none;
}

.clock {
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}
</style>
