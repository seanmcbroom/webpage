<template>
  <div class="content">
    <h1 class="sr-only">{{ t("blog") }}</h1>
    <p v-if="state === 'loading'">{{ t("loading") }}</p>
    <p v-else-if="state === 'error'">{{ t("blog-load-error") }}</p>
    <p v-else-if="posts.length === 0">{{ t("no-posts") }}</p>

    <ul v-else class="space-y-1">
      <li
        v-for="post in posts"
        :key="post.slug"
        class="flex items-baseline justify-between gap-5"
      >
        <RouterLink :to="localizePath(`/posts/${post.slug}`, locale)">{{
          post.title
        }}</RouterLink>
        <time
          :datetime="post.publishedAt ?? undefined"
          class="shrink-0 text-[var(--color-muted)] tabular-nums"
          >{{ formatPostDate(post.publishedAt, locale) }}</time
        >
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { onActivated, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import type { PostSummary } from "@/api/posts";
import { listPosts } from "@/api/posts";
import { useMeta } from "@/composables/useMeta";
import { formatPostDate } from "@/utils/dates";
import { getLocaleShort } from "@/utils/i18n";
import { localizePath } from "@/utils/locale-path";

const { t, locale } = useI18n();

const posts = ref<PostSummary[]>([]);
const state = ref<"loading" | "ready" | "error">("loading");

const load = async () => {
  try {
    posts.value = await listPosts(getLocaleShort(locale.value));
    state.value = "ready";
  } catch {
    // Keep showing what we had if a refresh fails
    if (state.value !== "ready") state.value = "error";
  }
};

watch(locale, load, { immediate: true });
// The view is cached by <KeepAlive>; pick up posts published since it was last shown
onActivated(() => {
  if (state.value !== "loading") void load();
});

useMeta({
  title: () => t("blog"),
  description: () => t("blog-meta-description"),
});
</script>
