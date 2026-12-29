<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { formatPostDate, sameDay } from "@/utils/dates";

/*
 * A rendered post: header plus body. Used by the post page and the editor preview, so
 * what you see while writing is what gets published.
 */

const props = defineProps<{
  title: string;
  description?: string;
  /** Rendered markdown (utils/markdown.ts) */
  html: string;
  publishedAt: string | null;
  updatedAt?: string | null;
}>();

const { t, locale } = useI18n();

const byline = computed(() =>
  [
    `${t("by")} ${t("name")}`,
    props.publishedAt &&
      `${t("uploaded")} ${formatPostDate(props.publishedAt, locale.value)}`,
    props.updatedAt &&
      !sameDay(props.publishedAt, props.updatedAt) &&
      `${t("updated")} ${formatPostDate(props.updatedAt, locale.value)}`,
  ]
    .filter(Boolean)
    .join(" • "),
);
</script>

<template>
  <article class="prose">
    <!-- Header -->
    <header class="not-prose mb-5 space-y-1">
      <!-- Title -->
      <h1 class="text-[26px] font-bold leading-tight">
        {{ title }}
      </h1>

      <!-- Metadata -->
      <p class="text-sm text-[var(--color-muted)]">{{ byline }}</p>

      <!-- Description -->
      <p v-if="description" class="italic">
        {{ description }}
      </p>

      <slot name="header"></slot>
    </header>

    <!-- Markdown content -->
    <div v-html="html"></div>
  </article>
</template>
