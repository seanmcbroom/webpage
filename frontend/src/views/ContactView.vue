<template>
  <div class="flex flex-col my-auto items-center text-center space-y-6">
    <a>
      {{ t("contact-disclaimer") }}
    </a>

    <div class="flex flex-col items-center">
      <span>
        {{ t("email") }}—<a href="mailto:sean.mcbroom@outlook.com"
          >sean.mcbroom@outlook.com</a
        >
      </span>
      <span> {{ t("phone") }}—<a>+1 (515) 333 7532 </a> </span>
      <span>
        {{ t("linkedin") }}—<a
          href="https://www.linkedin.com/in/sean-mcbroom/"
          target="_blank"
          >https://www.linkedin.com/in/sean-mcbroom</a
        >
      </span>
    </div>

    <RouterLink to="/">{{ t("home") }}</RouterLink>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";

import { useMeta } from "@/composables/useMeta";

const { t } = useI18n();

useMeta({
  title: () => t("contact"),
  description: () => t("contact-meta-description"),
});
</script>
