<template>
  <div class="flex flex-col my-auto items-center space-y-6 px-4">
    <p v-if="state === 'loading'" class="text-gray-500">{{ t("loading") }}</p>
    <p v-else-if="state === 'error'" class="text-gray-500">
      {{ t("blog-load-error") }}
    </p>
    <p v-else-if="posts.length === 0" class="text-gray-500">
      {{ t("no-posts") }}
    </p>

    <ul v-else class="flex flex-col space-y-3 max-w-[600px]">
      <li v-for="post in posts" :key="post.slug">
        <RouterLink :to="`/posts/${post.slug}`">{{ post.title }}</RouterLink>
        <span class="text-gray-500 text-sm ml-2">{{
          formatDate(post.publishedAt, locale)
        }}</span>
        <p v-if="post.description" class="text-gray-600 text-sm">
          {{ post.description }}
        </p>
      </li>
    </ul>

    <RouterLink to="/">{{ t("home") }}</RouterLink>
  </div>
</template>

<script setup lang="ts">
import { onActivated, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import type { PostSummary } from "@/api/posts";
import { listPosts } from "@/api/posts";
import { useMeta } from "@/composables/useMeta";
import { formatDate } from "@/utils/dates";
import { getLocaleShort } from "@/utils/i18n";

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
