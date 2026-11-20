<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { formatDate, sameDay } from "@/utils/dates";

/*
 * A rendered post: header plus body. Used by the post page and the editor preview, so
 * what you see while writing is what gets published.
 */

const AUTHOR = "Sean McBroom";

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
    `${t("by")} ${AUTHOR}`,
    props.publishedAt &&
      `${t("uploaded")} ${formatDate(props.publishedAt, locale.value)}`,
    props.updatedAt &&
      !sameDay(props.publishedAt, props.updatedAt) &&
      `${t("updated")} ${formatDate(props.updatedAt, locale.value)}`,
  ]
    .filter(Boolean)
    .join(" • "),
);
</script>

<template>
  <article class="prose">
    <header class="border-b border-gray-200 [&>*]:mb-5 [&>*]:mt-0 mb-5">
      <h1 class="font-extrabold text-3xl md:text-4xl leading-tight">
        {{ title }}
      </h1>

      <p class="text-gray-500 text-sm">{{ byline }}</p>

      <p v-if="description" class="text-gray-600 italic text-sm">
        {{ description }}
      </p>

      <slot name="header"></slot>
    </header>

    <!-- Markdown content -->
    <div v-html="html" class="[&>*]:mb-4 [&>*]:mt-4"></div>
  </article>
</template>
