<template>
  <div class="content">
    <h1 class="sr-only">{{ t("contact") }}</h1>
    <p>{{ t("contact-disclaimer") }}</p>

    <dl class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5">
      <template v-for="item in items" :key="item.label">
        <dt class="text-[var(--color-muted)]">{{ item.label }}</dt>
        <dd class="wrap-anywhere">
          <a :href="item.href" :target="item.target" rel="noopener">{{
            item.text
          }}</a>
        </dd>
      </template>
    </dl>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { useMeta } from "@/composables/useMeta";

const { t } = useI18n();

const items = computed(() => [
  {
    label: t("email"),
    text: "sean.mcbroom@outlook.com",
    href: "mailto:sean.mcbroom@outlook.com",
  },
  {
    label: t("linkedin"),
    text: "linkedin.com/in/sean-mcbroom",
    href: "https://www.linkedin.com/in/sean-mcbroom/",
    target: "_blank",
  },
]);

useMeta({
  title: () => t("contact"),
  description: () => t("contact-meta-description"),
});
</script>
