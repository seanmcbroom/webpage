<script setup lang="ts">
import { computed, onActivated, onDeactivated, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { ApiError } from "@/api/client";
import type { PostView } from "@/api/posts";
import { getPost } from "@/api/posts";
import PostArticle from "@/components/PostArticle.vue";
import { useMeta } from "@/composables/useMeta";
import {
  adminSession,
  checkSession,
  hasAdminHint,
} from "@/store/admin-session";
import { getLocaleShort } from "@/utils/i18n";
import { localizePath } from "@/utils/locale-path";
import { renderMarkdown } from "@/utils/markdown";

const route = useRoute();
const { t, locale } = useI18n();

const post = ref<PostView>();
const state = ref<"loading" | "ready" | "not-found" | "error">("loading");
const html = computed(() =>
  post.value ? renderMarkdown(post.value.body) : "",
);

const translated = computed(
  () => !post.value || post.value.locale === getLocaleShort(locale.value),
);

useMeta({
  title: () => post.value?.title,
  description: () => post.value?.description,
});

let latest = 0;

const load = async () => {
  const slug = route.params.slug;

  if (typeof slug !== "string") return;

  const request = ++latest;

  if (post.value?.slug !== slug) {
    post.value = undefined;
    state.value = "loading";
  }

  try {
    const result = await getPost(slug, getLocaleShort(locale.value));

    // Ignore responses to requests that were superseded by a newer navigation
    if (request !== latest) return;

    post.value = result;
    state.value = "ready";
  } catch (error) {
    if (request !== latest) return;

    post.value = undefined;
    state.value =
      error instanceof ApiError && error.status === 404 ? "not-found" : "error";
  }
};

// The view is cached by <KeepAlive> and reused for every post. Load whenever it's
// shown, which also picks up edits made since, and when the post or language changes
// while it's on screen.
const active = ref(false);

onActivated(() => {
  active.value = true;
  void load();

  // Only browsers that have signed in before ask whether to show "edit"
  if (hasAdminHint()) checkSession().catch(() => undefined);
});
onDeactivated(() => {
  active.value = false;
});
watch([() => route.params.slug, () => locale.value], () => {
  if (active.value) void load();
});
</script>

<template>
  <p v-if="state === 'loading'" class="content">{{ t("loading") }}</p>

  <PostArticle
    v-else-if="post"
    class="content max-w-none"
    :title="post.title"
    :description="post.description"
    :html="html"
    :published-at="post.publishedAt"
    :updated-at="post.updatedAt"
  >
    <template #header>
      <p v-if="!translated" class="text-gray-500 text-sm">
        {{ t("post-not-translated") }}
      </p>

      <RouterLink
        v-if="adminSession.admin"
        :to="`/admin/posts/${post.slug}`"
        class="text-sm"
        >edit post</RouterLink
      >
    </template>
  </PostArticle>

  <div v-else class="content">
    <h1 class="text-2xl font-bold leading-tight">
      {{
        state === "not-found"
          ? t("unavailable-blog-post")
          : t("blog-load-error")
      }}
    </h1>
    <RouterLink :to="localizePath('/blog', locale)">{{ t("blog") }}</RouterLink>
  </div>
</template>
