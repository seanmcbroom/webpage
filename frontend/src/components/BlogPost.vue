<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { ApiError } from "@/api/client";
import type { PostView } from "@/api/posts";
import { getPost } from "@/api/posts";
import { useMeta } from "@/composables/useMeta";
import { formatDate, sameDay } from "@/utils/dates";
import { getLocaleShort } from "@/utils/i18n";
import { renderMarkdown } from "@/utils/markdown";

const AUTHOR = "Sean McBroom";

const route = useRoute();
const { t, locale } = useI18n();

const post = ref<PostView>();
const state = ref<"loading" | "ready" | "not-found" | "error">("loading");
const html = computed(() =>
  post.value ? renderMarkdown(post.value.body) : "",
);

const byline = computed(() => {
  const p = post.value;

  if (!p) return "";

  return [
    `${t("by")} ${AUTHOR}`,
    p.publishedAt &&
      `${t("uploaded")} ${formatDate(p.publishedAt, locale.value)}`,
    !sameDay(p.publishedAt, p.updatedAt) &&
      `${t("updated")} ${formatDate(p.updatedAt, locale.value)}`,
  ]
    .filter(Boolean)
    .join(" • ");
});

const translated = computed(
  () => !post.value || post.value.locale === getLocaleShort(locale.value),
);

useMeta({
  title: () => post.value?.title,
  description: () => post.value?.description,
});

let latest = 0;

const load = async (slug: string, lang: string) => {
  const request = ++latest;

  if (post.value?.slug !== slug) {
    post.value = undefined;
    state.value = "loading";
  }

  try {
    const result = await getPost(slug, getLocaleShort(lang));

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

// Watch both slug and locale. The view is cached by <KeepAlive>, so the same instance
// is reused for every post; the slug is undefined while another route is shown.
watch(
  [() => route.params.slug, () => locale.value],
  ([slug, lang]) => {
    if (typeof slug === "string" && lang) void load(slug, lang);
  },
  { immediate: true },
);
</script>

<template>
  <article
    class="prose md:max-w-[700px] max-w-[500px] mx-auto my-10 px-4 sm:px-6 lg:px-0"
  >
    <p v-if="state === 'loading'" class="text-gray-500">{{ t("loading") }}</p>

    <template v-else-if="post">
      <!-- Header -->
      <header class="border-b border-gray-200 [&>*]:mb-5 [&>*]:mt-0 mb-5">
        <h1 class="font-extrabold text-3xl md:text-4xl leading-tight">
          {{ post.title }}
        </h1>

        <p class="text-gray-500 text-sm">{{ byline }}</p>

        <p v-if="post.description" class="text-gray-600 italic text-sm">
          {{ post.description }}
        </p>

        <p v-if="!translated" class="text-gray-500 text-sm">
          {{ t("post-not-translated") }}
        </p>

        <LanguageSelector />
      </header>

      <!-- Markdown content -->
      <div v-html="html" class="[&>*]:mb-4 [&>*]:mt-4"></div>
    </template>

    <template v-else>
      <h1 class="font-extrabold text-3xl md:text-4xl leading-tight">
        {{
          state === "not-found"
            ? t("unavailable-blog-post")
            : t("blog-load-error")
        }}
      </h1>
      <RouterLink to="/blog">{{ t("blog") }}</RouterLink>
    </template>
  </article>
</template>
