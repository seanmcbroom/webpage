<template>
  <ResponsiveImage
    :srcAvif="gunflintAvif"
    :srcWebp="gunflintWebp"
    :srcFallback="gunflintFallback"
    :alt="t('gunflint-alt')"
    :breakpoints="[{ maxWidth: 591, size: '100vw' }]"
    loading="eager"
  />
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";

import gunflintAvif from "@/assets/images/gunflint.jpg?w=380;560;840;1120&format=avif&as=srcset";
import gunflintWebp from "@/assets/images/gunflint.jpg?w=380;560;840;1120&format=webp&as=srcset";
import gunflintFallback from "@/assets/images/gunflint.jpg?w=560&as=url";
import { useMeta } from "@/composables/useMeta";

const { t } = useI18n();

useMeta({
  title: () => t("home"),
  description: () => t("home-meta-description"),
});
</script>
