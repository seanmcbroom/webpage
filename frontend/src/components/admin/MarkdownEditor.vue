<script setup lang="ts">
import { ref } from "vue";

import { uploadImage } from "@/api/admin";
import { ApiError } from "@/api/client";
import { prepareImage } from "@/utils/images";
import type { TextEdit, TextSelection } from "@/utils/text-editing";
import { insertBlock, link, prefixLines, wrap } from "@/utils/text-editing";

/*
 * Markdown textarea with a formatting toolbar. Images pasted, dropped or picked are
 * resized in the browser, uploaded, and inserted as their own paragraph.
 */

const model = defineModel<string>({ required: true });
const emit = defineEmits<{
  /** Number of images still uploading */
  uploading: [count: number];
  error: [message: string];
}>();

const textarea = ref<HTMLTextAreaElement>();
const fileInput = ref<HTMLInputElement>();
const dragging = ref(false);

let uploads = 0;
let uploadId = 0;

const HEADING = /^#{1,6} /;

const selection = (): TextSelection => {
  const el = textarea.value!;

  return { value: el.value, start: el.selectionStart, end: el.selectionEnd };
};

function apply(edit: TextEdit) {
  const el = textarea.value;

  if (!el) return;

  el.focus();
  el.setSelectionRange(edit.start, edit.end);

  // insertText keeps the browser's undo history (Ctrl+Z); setRangeText is the fallback
  if (!edit.text || !document.execCommand("insertText", false, edit.text)) {
    el.setRangeText(edit.text, edit.start, edit.end);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  el.setSelectionRange(edit.selectionStart, edit.selectionEnd);
}

const tools: {
  label: string;
  title: string;
  class?: string;
  edit: () => TextEdit;
}[] = [
  {
    label: "H2",
    title: "Heading",
    edit: () => prefixLines(selection(), "## ", HEADING),
  },
  {
    label: "H3",
    title: "Subheading",
    edit: () => prefixLines(selection(), "### ", HEADING),
  },
  {
    label: "B",
    title: "Bold (Ctrl+B)",
    class: "font-bold",
    edit: () => wrap(selection(), "**"),
  },
  {
    label: "I",
    title: "Italic (Ctrl+I)",
    class: "italic",
    edit: () => wrap(selection(), "_"),
  },
  { label: "link", title: "Link (Ctrl+K)", edit: () => link(selection()) },
  {
    label: "quote",
    title: "Quote",
    edit: () => prefixLines(selection(), "> "),
  },
  { label: "list", title: "List", edit: () => prefixLines(selection(), "- ") },
  {
    label: "code",
    title: "Inline code",
    class: "font-mono",
    edit: () => wrap(selection(), "`", "`", "code"),
  },
];

const shortcuts: Record<string, () => TextEdit> = {
  b: () => wrap(selection(), "**"),
  i: () => wrap(selection(), "_"),
  k: () => link(selection()),
};

function onKeydown(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
    return;
  }

  const edit = shortcuts[event.key.toLowerCase()];

  if (edit) {
    event.preventDefault();
    apply(edit());
  }
}

/* Images */

function setUploads(change: number) {
  uploads += change;
  emit("uploading", uploads);
}

/** Alt text from the file name, minus characters that would break the markdown */
const altText = (file: File) =>
  (file.name.replace(/\.[^.]+$/, "") || "image").replace(/[[\]\\]/g, "");

/** Swap a placeholder for its final text without moving the cursor */
function replacePlaceholder(placeholder: string, text: string) {
  const el = textarea.value;
  const start = el?.value.indexOf(placeholder) ?? -1;

  // Deleted while uploading
  if (!el || start === -1) return;

  el.setRangeText(text, start, start + placeholder.length, "preserve");
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

async function uploadOne(file: File) {
  const alt = altText(file);
  const placeholder = `![Uploading ${alt}…](#uploading-${++uploadId})`;

  apply(insertBlock(selection(), placeholder));
  setUploads(1);

  try {
    const { url } = await uploadImage(await prepareImage(file));

    replacePlaceholder(placeholder, `![${alt}](${url})`);
  } catch (error) {
    replacePlaceholder(placeholder, "");
    emit(
      "error",
      `Couldn't upload ${file.name || "the image"}: ${
        error instanceof ApiError
          ? error.message
          : "this browser can't read that image."
      }`,
    );
  } finally {
    setUploads(-1);
  }
}

function upload(files: File[]) {
  const images = files.filter((file) => file.type.startsWith("image/"));

  if (images.length < files.length) {
    emit("error", "Only images can be added to a post.");
  }

  for (const file of images) void uploadOne(file);
}

function onPaste(event: ClipboardEvent) {
  const data = event.clipboardData;

  // Anything with text pastes as text (spreadsheet cells also carry a picture of
  // themselves, for example)
  if (!data?.files.length || data.getData("text/plain")) return;

  event.preventDefault();
  upload([...data.files]);
}

function onDragOver(event: DragEvent) {
  if (!event.dataTransfer?.types.includes("Files")) return;

  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  dragging.value = true;
}

function onDrop(event: DragEvent) {
  dragging.value = false;

  const files = [...(event.dataTransfer?.files ?? [])];

  if (!files.length) return;

  event.preventDefault();
  upload(files);
}

function onFilesPicked() {
  const input = fileInput.value!;

  upload([...(input.files ?? [])]);
  input.value = "";
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex flex-wrap gap-1" role="toolbar" aria-label="Formatting">
      <button
        v-for="tool in tools"
        :key="tool.label"
        type="button"
        class="admin-btn !px-2"
        :class="tool.class"
        :title="tool.title"
        @mousedown.prevent
        @click="apply(tool.edit())"
      >
        {{ tool.label }}
      </button>
      <button
        type="button"
        class="admin-btn !px-2"
        title="Add images (or paste / drop them into the text)"
        @click="fileInput?.click()"
      >
        image
      </button>
      <input
        ref="fileInput"
        type="file"
        accept="image/*"
        multiple
        class="hidden"
        @change="onFilesPicked"
      />
    </div>

    <textarea
      ref="textarea"
      v-model="model"
      aria-label="Post body (markdown)"
      placeholder="Write the post in Markdown…"
      class="admin-input min-h-[28rem] resize-y font-mono text-sm leading-relaxed field-sizing-content"
      :class="{
        'outline-2 outline-dashed outline-[var(--color-accent)]': dragging,
      }"
      @keydown="onKeydown"
      @paste="onPaste"
      @dragover="onDragOver"
      @dragleave="dragging = false"
      @drop="onDrop"
    ></textarea>

    <p class="text-xs text-gray-500">
      Paste, drop or pick images to upload them. An image on a line of its own
      is shown with a caption:
      <code>![alt text](/uploads/… "caption")</code>
    </p>
  </div>
</template>
