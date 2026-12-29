<script setup lang="ts">
import "./admin.css";

import { refDebounced, useEventListener } from "@vueuse/core";
import { computed, reactive, ref, watch } from "vue";
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  useRouter,
} from "vue-router";

import type { PostDocument, PostInput } from "@/api/admin";
import {
  createPost,
  deletePost,
  getPostDocument,
  setPostPrivate,
  updatePost,
} from "@/api/admin";
import { ApiError } from "@/api/client";
import type { Translation } from "@/api/posts";
import MarkdownEditor from "@/components/admin/MarkdownEditor.vue";
import PostArticle from "@/components/PostArticle.vue";
import { useMeta } from "@/composables/useMeta";
import { i18n } from "@/plugins/i18n";
import { formatDate, today } from "@/utils/dates";
import { getLocaleNativeName } from "@/utils/i18n";
import { imageUrls, renderMarkdown } from "@/utils/markdown";
import { isValidSlug, slugify } from "@/utils/slug";

defineOptions({ name: "AdminPostEditor" });

const DEFAULT_LOCALE = "en";
/** The site's languages, English first */
const LOCALES = [
  DEFAULT_LOCALE,
  ...i18n.availableLocales.filter((code) => code !== DEFAULT_LOCALE),
];
/** Roughly what search results and link previews show before cutting off */
const DESCRIPTION_HINT = 160;
const DESCRIPTION_MAX = 500;

const route = useRoute();
const router = useRouter();

const emptyTranslation = (): Translation => ({
  title: "",
  description: "",
  body: "",
});
const blankPost = (): PostInput => ({
  slug: "",
  cover: null,
  publishedAt: null,
  translations: { [DEFAULT_LOCALE]: emptyTranslation() },
});

const form = reactive<PostInput>(blankPost());
/** The post as last saved; undefined until it exists on the server */
const saved = ref<PostDocument>();
const savedSnapshot = ref("");
const state = ref<"loading" | "ready" | "not-found" | "error">("loading");
const activeLocale = ref(DEFAULT_LOCALE);
/** New posts: the slug follows the English title until it's typed by hand */
const slugEdited = ref(false);
const saving = ref(false);
const uploading = reactive<Record<string, number>>({});
const error = ref("");
/** Small screens show the editor or the preview; large screens show both */
const view = ref<"write" | "preview">("write");

/** The slug whose post the form holds (null: nothing loaded yet) */
let shownSlug: string | undefined | null = null;
/** Skip the unsaved-changes prompt (after deleting, or when sent to sign in) */
let leaving = false;

const snapshot = (post: PostInput) => JSON.stringify(post);
const dirty = computed(
  () => state.value === "ready" && snapshot(form) !== savedSnapshot.value,
);
const uploadsInFlight = computed(() =>
  Object.values(uploading).reduce((sum, n) => sum + n, 0),
);
const published = computed(() => Boolean(saved.value?.publishedAt));

const presentLocales = computed(() =>
  Object.keys(form.translations).sort((a, b) =>
    a === DEFAULT_LOCALE ? -1 : b === DEFAULT_LOCALE ? 1 : a.localeCompare(b),
  ),
);
const missingLocales = computed(() =>
  LOCALES.filter((code) => !form.translations[code]),
);
const current = computed(
  () =>
    form.translations[activeLocale.value] ??
    form.translations[presentLocales.value[0]],
);

const localeName = (code: string) => getLocaleNativeName(code) ?? code;
const fileName = (url: string) => url.split("/").pop() ?? url;

const images = computed(() => [
  ...new Set(
    Object.values(form.translations).flatMap((t) => imageUrls(t.body)),
  ),
]);
const coverOptions = computed(() =>
  form.cover && !images.value.includes(form.cover)
    ? [...images.value, form.cover]
    : images.value,
);
const coverPreview = computed(() => form.cover ?? images.value[0]);

// Debounced so the preview doesn't rebuild on every keystroke
const previewBody = refDebounced(
  computed(() => current.value?.body ?? ""),
  150,
);
const previewHtml = computed(() => renderMarkdown(previewBody.value));

const status = computed(() => {
  if (uploadsInFlight.value) {
    return `uploading ${uploadsInFlight.value} image${uploadsInFlight.value > 1 ? "s" : ""}…`;
  }

  if (saving.value) return "saving…";
  if (dirty.value) return "unsaved changes";

  return saved.value ? "all changes saved" : "";
});

useMeta({
  title: () =>
    saved.value
      ? `editing: ${saved.value.translations[DEFAULT_LOCALE]?.title ?? saved.value.slug}`
      : "new post",
});

/* Loading */

function fill(doc: PostDocument | undefined) {
  const post: PostInput = doc
    ? {
        slug: doc.slug,
        cover: doc.cover,
        publishedAt: doc.publishedAt,
        translations: structuredClone(doc.translations),
      }
    : blankPost();

  Object.assign(form, post);
  saved.value = doc;
  savedSnapshot.value = snapshot(form);
  slugEdited.value = Boolean(doc);
  error.value = "";

  if (!form.translations[activeLocale.value]) {
    activeLocale.value = presentLocales.value[0];
  }
}

async function load(slug: string | undefined) {
  if (!slug) {
    fill(undefined);
    state.value = "ready";

    return;
  }

  state.value = "loading";

  try {
    fill(await getPostDocument(slug));
    state.value = "ready";
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      leaving = true;
      await router.replace({
        name: "admin-login",
        query: { next: route.fullPath },
      });

      return;
    }

    state.value =
      e instanceof ApiError && e.status === 404 ? "not-found" : "error";
  }
}

watch(
  () => route.params.slug,
  (param) => {
    // Ignore the route changing to another page while this one transitions out
    if (route.name !== "admin-new-post" && route.name !== "admin-edit-post") {
      return;
    }

    const slug = typeof param === "string" ? param : undefined;

    // Already showing it, e.g. the URL was just updated after saving
    if (slug === shownSlug) return;

    shownSlug = slug;
    void load(slug);
  },
  { immediate: true },
);

watch(
  () => form.translations[DEFAULT_LOCALE]?.title,
  (title) => {
    if (!saved.value && !slugEdited.value) form.slug = slugify(title ?? "");
  },
);

/* Saving */

function problem(input: PostInput): string | undefined {
  if (!input.slug) return "Give the post a URL (slug).";

  if (!isValidSlug(input.slug)) {
    return "The URL (slug) can only use lowercase letters, numbers and single dashes.";
  }

  for (const [code, translation] of Object.entries(input.translations)) {
    if (!translation.title.trim()) {
      return `The ${localeName(code)} version needs a title.`;
    }
  }

  return undefined;
}

function saveError(e: unknown): string {
  if (e instanceof ApiError) {
    return e.status === 401
      ? "You've been signed out. Sign in again in another tab, then save again: your changes are still here."
      : `Couldn't save: ${e.message}`;
  }

  return "Couldn't save: the server can't be reached. Your changes are still here.";
}

/** Save the form, with `changes` applied (e.g. a publish date) once the server accepts them */
async function save(changes: Partial<PostInput> = {}): Promise<boolean> {
  if (saving.value || state.value !== "ready") return false;

  if (uploadsInFlight.value) {
    error.value = "Wait for the images to finish uploading, then save.";

    return false;
  }

  const input: PostInput = {
    ...(JSON.parse(snapshot(form)) as PostInput),
    ...changes,
  };
  const invalid = problem(input);

  if (invalid) {
    error.value = invalid;

    return false;
  }

  saving.value = true;
  error.value = "";

  try {
    const doc = saved.value
      ? await updatePost(saved.value.slug, input)
      : await createPost(input);

    Object.assign(form, changes);
    saved.value = doc;
    savedSnapshot.value = snapshot(input);
    slugEdited.value = true;

    if (shownSlug !== doc.slug) {
      shownSlug = doc.slug;
      await router.replace({
        name: "admin-edit-post",
        params: { slug: doc.slug },
      });
    }

    return true;
  } catch (e) {
    error.value = saveError(e);

    return false;
  } finally {
    saving.value = false;
  }
}

const publish = () => save({ publishedAt: form.publishedAt ?? today() });
const unpublish = () => save({ publishedAt: null });

/** Takes effect right away and leaves unsaved edits alone */
async function togglePrivate() {
  const post = saved.value;

  if (!post || saving.value) return;

  saving.value = true;
  error.value = "";

  try {
    saved.value = await setPostPrivate(post.slug, !post.private);
  } catch (e) {
    error.value = saveError(e);
  } finally {
    saving.value = false;
  }
}

const publishDate = computed({
  get: () => form.publishedAt ?? "",
  // Clearing the date input doesn't unpublish; that's what the button is for
  set: (value: string) => {
    if (value) form.publishedAt = value;
  },
});

async function remove() {
  const post = saved.value;

  if (!post) return;

  const title = post.translations[DEFAULT_LOCALE]?.title ?? post.slug;

  if (!confirm(`Delete "${title}"? This can't be undone.`)) return;

  try {
    await deletePost(post.slug);
    leaving = true;
    await router.push("/admin");
  } catch (e) {
    error.value = `Couldn't delete: ${e instanceof Error ? e.message : e}`;
  }
}

/* Translations */

function addTranslation(code: string) {
  form.translations[code] = emptyTranslation();
  activeLocale.value = code;
}

function removeTranslation(code: string) {
  const { title, description, body } = form.translations[code];

  if (
    (title || description || body) &&
    !confirm(
      `Remove the ${localeName(code)} version? It's deleted when you save.`,
    )
  ) {
    return;
  }

  delete form.translations[code];
  delete uploading[code];
  activeLocale.value = DEFAULT_LOCALE;
}

/* Keyboard and leaving */

useEventListener(window, "keydown", (event: KeyboardEvent) => {
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    event.key.toLowerCase() === "s"
  ) {
    event.preventDefault();
    void save();
  }
});

useEventListener(window, "beforeunload", (event: BeforeUnloadEvent) => {
  if (dirty.value || uploadsInFlight.value) event.preventDefault();
});

const confirmDiscard = () =>
  leaving ||
  !(dirty.value || uploadsInFlight.value) ||
  confirm("You have unsaved changes. Leave without saving them?");

onBeforeRouteLeave(() => confirmDiscard());
onBeforeRouteUpdate((to) =>
  to.params.slug === shownSlug ? true : confirmDiscard(),
);
</script>

<template>
  <div class="w-full max-w-[1400px] px-4 mb-10">
    <!-- Toolbar -->
    <div
      class="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gray-200 bg-[var(--color-background)] py-3"
    >
      <RouterLink to="/admin" class="text-sm">← posts</RouterLink>

      <template v-if="state === 'ready'">
        <span
          v-if="published"
          class="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-900"
          >published {{ formatDate(saved?.publishedAt, "en") }}</span
        >
        <span
          v-else
          class="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900"
          >draft</span
        >
        <span
          v-if="saved?.private"
          class="rounded bg-gray-200 px-1.5 py-0.5 text-xs text-gray-800"
          >private</span
        >
        <span class="text-sm text-gray-500" aria-live="polite">{{
          status
        }}</span>

        <div class="ml-auto flex flex-wrap gap-2">
          <RouterLink
            v-if="published && saved && !saved.private"
            :to="`/posts/${saved.slug}`"
            class="admin-btn"
            >view</RouterLink
          >
          <button
            v-if="saved"
            type="button"
            class="admin-btn danger"
            @click="remove"
          >
            delete
          </button>
          <template v-if="published">
            <button
              type="button"
              class="admin-btn"
              :disabled="saving"
              @click="unpublish"
            >
              unpublish
            </button>
            <button
              type="button"
              class="admin-btn"
              :disabled="saving"
              @click="togglePrivate"
            >
              {{ saved?.private ? "make public" : "make private" }}
            </button>
            <button
              type="button"
              class="admin-btn primary"
              :disabled="saving"
              title="Ctrl+S"
              @click="save()"
            >
              save
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              class="admin-btn"
              :disabled="saving"
              title="Ctrl+S"
              @click="save()"
            >
              save draft
            </button>
            <button
              type="button"
              class="admin-btn primary"
              :disabled="saving"
              @click="publish"
            >
              publish
            </button>
          </template>
        </div>
      </template>
    </div>

    <p v-if="state === 'loading'" class="mt-6 text-gray-500">loading…</p>

    <div v-else-if="state !== 'ready'" class="mt-6 space-y-2">
      <p class="admin-error">
        {{
          state === "not-found"
            ? "This post doesn't exist. It may have been deleted or renamed."
            : "Couldn't load the post. Is the backend running?"
        }}
      </p>
      <RouterLink to="/admin">back to all posts</RouterLink>
    </div>

    <div v-else class="mt-4 space-y-5">
      <p v-if="error" class="admin-error" role="alert">{{ error }}</p>

      <!-- Post settings, shared by every language -->
      <div class="grid gap-4 md:grid-cols-3">
        <div>
          <label class="admin-label" for="slug">URL</label>
          <div class="flex items-center gap-1">
            <span class="text-sm text-gray-500">/posts/</span>
            <input
              id="slug"
              v-model.trim="form.slug"
              class="admin-input font-mono text-sm"
              placeholder="from-the-title"
              spellcheck="false"
              autocomplete="off"
              @input="
                slugEdited =
                  ($event.target as HTMLInputElement).value.trim() !== ''
              "
            />
          </div>
          <p
            v-if="published && saved && form.slug !== saved.slug"
            class="mt-1 text-xs text-amber-800"
          >
            Changing the URL of a published post breaks existing links to it.
          </p>
        </div>

        <div>
          <label class="admin-label" for="published-at">publish date</label>
          <input
            v-if="form.publishedAt"
            id="published-at"
            v-model="publishDate"
            class="admin-input"
            type="date"
            required
          />
          <p v-else class="py-1 text-sm text-gray-500">set when you publish</p>
        </div>

        <div>
          <label class="admin-label" for="cover">link preview image</label>
          <div class="flex items-center gap-2">
            <img
              v-if="coverPreview"
              :src="coverPreview"
              alt=""
              class="h-9 w-14 shrink-0 rounded border border-gray-200 object-cover"
            />
            <select id="cover" v-model="form.cover" class="admin-input">
              <option :value="null">
                {{ images.length ? "first image in the post" : "none yet" }}
              </option>
              <option v-for="url in coverOptions" :key="url" :value="url">
                {{ fileName(url) }}
              </option>
            </select>
          </div>
        </div>
      </div>

      <!-- Languages -->
      <div
        class="flex flex-wrap items-end gap-1 border-b border-gray-200"
        role="tablist"
        aria-label="Language"
      >
        <button
          v-for="code in presentLocales"
          :key="code"
          type="button"
          role="tab"
          :aria-selected="code === activeLocale"
          class="-mb-px rounded-t border px-3 py-1 text-sm"
          :class="
            code === activeLocale
              ? 'border-gray-200 border-b-[var(--color-background)] bg-[var(--color-background)] font-semibold'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          "
          @click="activeLocale = code"
        >
          {{ localeName(code) }}
        </button>
        <button
          v-for="code in missingLocales"
          :key="code"
          type="button"
          class="px-3 py-1 text-sm text-gray-500 hover:text-gray-800"
          @click="addTranslation(code)"
        >
          + add {{ localeName(code) }}
        </button>
        <button
          v-if="activeLocale !== DEFAULT_LOCALE"
          type="button"
          class="ml-auto px-1 py-1 text-xs text-red-700 hover:underline"
          @click="removeTranslation(activeLocale)"
        >
          remove {{ localeName(activeLocale) }} version
        </button>
      </div>

      <template v-if="current">
        <div class="space-y-3">
          <div>
            <label class="admin-label" for="title">title</label>
            <input
              id="title"
              v-model="current.title"
              class="admin-input text-xl font-bold"
              autocomplete="off"
            />
          </div>
          <div>
            <label class="admin-label" for="description">
              description
              <span class="text-gray-400">
                (shown in the blog list, search results and link previews)
              </span>
            </label>
            <textarea
              id="description"
              v-model="current.description"
              class="admin-input text-sm"
              rows="2"
              :maxlength="DESCRIPTION_MAX"
            ></textarea>
            <p
              class="text-right text-xs"
              :class="
                current.description.length > DESCRIPTION_HINT
                  ? 'text-amber-800'
                  : 'text-gray-400'
              "
            >
              {{ current.description.length }} / {{ DESCRIPTION_HINT }}
              <template v-if="current.description.length > DESCRIPTION_HINT">
                · may be cut off in previews
              </template>
            </p>
          </div>
        </div>

        <!-- Small screens: switch between writing and the preview -->
        <div class="flex gap-1 lg:hidden">
          <button
            v-for="option in ['write', 'preview'] as const"
            :key="option"
            type="button"
            class="admin-btn"
            :class="{ primary: view === option }"
            @click="view = option"
          >
            {{ option }}
          </button>
        </div>

        <div class="grid items-start gap-6 lg:grid-cols-2">
          <div :class="{ 'hidden lg:block': view === 'preview' }">
            <!-- One editor per language keeps each one's cursor, undo history and uploads -->
            <MarkdownEditor
              v-for="code in presentLocales"
              v-show="code === activeLocale"
              :key="code"
              v-model="form.translations[code].body"
              @uploading="(count: number) => (uploading[code] = count)"
              @error="(message: string) => (error = message)"
            />
          </div>

          <div
            class="rounded border border-gray-200 px-4 lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto"
            :class="{ 'hidden lg:block': view === 'write' }"
            aria-label="Preview"
          >
            <PostArticle
              class="mx-auto my-6 max-w-[700px]"
              :title="current.title || 'Untitled'"
              :description="current.description"
              :html="previewHtml"
              :published-at="form.publishedAt ?? today()"
              :updated-at="form.publishedAt ? saved?.updatedAt : undefined"
            />
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
