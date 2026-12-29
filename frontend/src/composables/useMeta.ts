import type { MaybeRefOrGetter } from "vue";
import { onActivated, onDeactivated, toValue, watch } from "vue";
import { useI18n } from "vue-i18n";

import { upperFirst } from "@/utils/data-manipulation";

const DEFAULT_TITLE = "Sean McBroom";

export interface PageMeta {
  title: MaybeRefOrGetter<string | undefined>;
  description?: MaybeRefOrGetter<string | undefined>;
}

export function useMeta(meta: PageMeta) {
  const { locale } = useI18n();
  let active = true;

  const updateMeta = () => {
    // Cached views keep reacting to changes; only the one on screen sets the title
    if (!active) return;

    const title = toValue(meta.title);

    document.title = title
      ? `${upperFirst(title)} | ${DEFAULT_TITLE}`
      : DEFAULT_TITLE;

    const description = toValue(meta.description);

    if (description) {
      let el = document.querySelector('meta[name="description"]');

      if (!el) {
        el = document.createElement("meta");
        el.setAttribute("name", "description");
        document.head.appendChild(el);
      }

      el.setAttribute("content", description);
    }
  };

  watch(
    [
      () => locale.value,
      () => toValue(meta.title),
      () => toValue(meta.description)
    ],
    updateMeta,
    { immediate: true }
  );

  // Views are cached by <KeepAlive> in App.vue, so re-apply when a cached view is shown again
  onActivated(() => {
    active = true;
    updateMeta();
  });
  onDeactivated(() => {
    active = false;
  });
}
