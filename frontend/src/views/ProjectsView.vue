<template>
  <div class="content">
    <h1 class="sr-only">{{ t("projects") }}</h1>

    <ul class="space-y-2">
      <li v-for="project in projects" :key="project.name">
        <div class="flex items-baseline justify-between gap-5">
          <a
            v-if="project.href"
            :href="project.href"
            target="_blank"
            rel="noopener"
            >{{ project.name }}</a
          >
          <span v-else>{{ project.name }}</span>
          <span class="shrink-0 text-[var(--color-muted)] tabular-nums">{{
            project.year
          }}</span>
        </div>
        <p>{{ t(project.description) }}</p>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";

import { useMeta } from "@/composables/useMeta";

interface Project {
  name: string;
  /** The year it started */
  year: number;
  /** Left out when there's nothing of mine to link to anymore */
  href?: string;
  /** Key in locales/*.json */
  description: string;
}

// Newest first. Only the ones worth showing; the rest are on GitHub.
const projects: Project[] = [
  {
    name: "Firefly Reader",
    year: 2026,
    href: "https://github.com/seanmcbroom/firefly-reader",
    description: "project-firefly",
  },
  {
    name: "Momentum Arts",
    year: 2026,
    href: "https://momentumarts.org",
    description: "project-momentum-arts",
  },
  {
    name: "Jellyfin Dual Subtitles",
    year: 2026,
    href: "https://github.com/seanmcbroom/dual-sub-jellyfin",
    description: "project-dual-sub",
  },
  {
    name: "JMdictSQLite",
    year: 2025,
    href: "https://github.com/seanmcbroom/JMdictSQLite",
    description: "project-jmdict-sqlite",
  },
  {
    name: "Emote Manager",
    year: 2023,
    description: "project-emote-manager",
  },
];

const { t } = useI18n();

useMeta({
  title: () => t("projects"),
  description: () => t("projects-meta-description"),
});
</script>
