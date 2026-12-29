<template>
  <div class="content">
    <h1 class="sr-only">{{ t("about") }}</h1>
    <ResponsiveImage
      :srcWebp="pfpWebp"
      :srcFallback="pfpFallback"
      alt=""
      :breakpoints="[{ maxWidth: 480, size: 110 }]"
      styles="rounded-[10%]"
      loading="eager"
      class="float-left mr-4 mb-1 mt-1 w-[160px] max-[480px]:w-[110px]"
    />
    <p>{{ t("about-description") }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";

import pfpFallback from "@/assets/images/pfp.jpg?w=160&as=url";
import pfpWebp from "@/assets/images/pfp.jpg?w=320;220;160&format=webp&as=srcset";
import { useMeta } from "@/composables/useMeta";

const { t } = useI18n();

useMeta({
  title: () => t("about"),
  description: () => t("about-meta-description"),
});
</script>
