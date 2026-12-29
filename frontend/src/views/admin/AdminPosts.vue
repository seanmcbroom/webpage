<script setup lang="ts">
import "./admin.css";

import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import { deletePost, listAllPosts, logout, setPostPrivate } from "@/api/admin";
import { ApiError } from "@/api/client";
import type { PostSummary } from "@/api/posts";
import { useMeta } from "@/composables/useMeta";
import { setSession } from "@/store/admin-session";
import { formatDate } from "@/utils/dates";

defineOptions({ name: "AdminPosts" });

const router = useRouter();

const posts = ref<PostSummary[]>([]);
const state = ref<"loading" | "ready" | "error">("loading");
const error = ref("");

useMeta({ title: "posts" });

const date = (value: string | null) => formatDate(value, "en");

const load = async () => {
  try {
    posts.value = await listAllPosts("en");
    state.value = "ready";
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      await router.replace({ name: "admin-login", query: { next: "/admin" } });

      return;
    }

    state.value = "error";
  }
};

onMounted(load);

const remove = async (post: PostSummary) => {
  if (!confirm(`Delete "${post.title}"? This can't be undone.`)) return;

  error.value = "";

  try {
    await deletePost(post.slug);
    posts.value = posts.value.filter((p) => p.slug !== post.slug);
  } catch (e) {
    error.value = `Couldn't delete: ${e instanceof Error ? e.message : e}`;
  }
};

const togglePrivate = async (post: PostSummary) => {
  error.value = "";

  try {
    post.private = (await setPostPrivate(post.slug, !post.private)).private;
  } catch (e) {
    error.value = `Couldn't change it: ${e instanceof Error ? e.message : e}`;
  }
};

const signOut = async () => {
  try {
    await logout();
  } finally {
    setSession({ enabled: true, admin: false });
    await router.push("/");
  }
};
</script>

<template>
  <div class="w-full max-w-[900px] px-4 my-10 space-y-6">
    <div class="flex flex-wrap items-center gap-3">
      <h1 class="text-2xl font-bold mr-auto">posts</h1>
      <RouterLink to="/blog" class="text-sm">view blog</RouterLink>
      <button class="admin-btn" type="button" @click="signOut">sign out</button>
      <RouterLink to="/admin/posts/new" class="admin-btn primary"
        >new post</RouterLink
      >
    </div>

    <p v-if="error" class="admin-error" role="alert">{{ error }}</p>

    <p v-if="state === 'loading'" class="text-gray-500">loading…</p>
    <p v-else-if="state === 'error'" class="admin-error">
      Couldn't load posts. Is the backend running?
    </p>
    <p v-else-if="posts.length === 0" class="text-gray-600">
      No posts yet.
      <RouterLink to="/admin/posts/new">Write the first one.</RouterLink>
    </p>

    <ul v-else class="divide-y divide-gray-200 border-y border-gray-200">
      <li
        v-for="post in posts"
        :key="post.slug"
        class="flex flex-wrap items-center gap-x-4 gap-y-1 py-3"
      >
        <div class="mr-auto min-w-0">
          <RouterLink :to="`/admin/posts/${post.slug}`" class="font-semibold">{{
            post.title
          }}</RouterLink>
          <div class="text-sm text-gray-500">
            <span v-if="post.publishedAt"
              >published {{ date(post.publishedAt) }}</span
            >
            <span
              v-else
              class="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900"
              >draft</span
            >
            <span
              v-if="post.private"
              class="ml-1.5 rounded bg-gray-200 px-1.5 py-0.5 text-xs text-gray-800"
              >private</span
            >
            <span> · edited {{ date(post.updatedAt) }}</span>
            <span> · {{ post.locales.join(", ") }}</span>
          </div>
        </div>

        <RouterLink
          v-if="post.publishedAt && !post.private"
          :to="`/posts/${post.slug}`"
          class="text-sm"
          >view</RouterLink
        >
        <RouterLink :to="`/admin/posts/${post.slug}`" class="admin-btn"
          >edit</RouterLink
        >
        <button
          v-if="post.publishedAt"
          class="admin-btn"
          type="button"
          @click="togglePrivate(post)"
        >
          {{ post.private ? "make public" : "make private" }}
        </button>
        <button class="admin-btn danger" type="button" @click="remove(post)">
          delete
        </button>
      </li>
    </ul>
  </div>
</template>
