<template>
  <div class="flex flex-col my-auto items-center space-y-3">
    <span
      class="md:text-4xl text-xl font-bold italic text-center text-regal-blue"
    >
      SEAN MCBROOM
    </span>

    <ResponsiveImage
      :srcAvif="gunflintAvif"
      :srcWebp="gunflintWebp"
      :srcFallback="gunflintFallback"
      alt="Gunlint Lake"
      :breakpoints="[
        { maxWidth: 768, size: 300 },
        { maxWidth: 1024, size: 500 },
      ]"
      styles="w-auto max-w-[500px]"
      loading="eager"
    />

    <span class="text-lg font-600 text-center">
      {{ $t("time in wdm") }}{{ $i18n.locale === "ja" ? "" : " "
      }}<span class="font-bold">{{ currentTime }}</span>
    </span>

    <div class="flex flex-row space-x-1 text-sm">
      <template v-for="(link, index) in links" :key="index">
        <a
          v-if="link.newTab"
          :href="link.href"
          target="_blank"
          rel="noopener"
          >{{ link.text }}</a
        >
        <RouterLink v-else :to="link.href">{{ link.text }}</RouterLink>
        <span v-if="index !== links.length - 1"> // </span>
      </template>
    </div>

    <LanguageSelector />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, watchEffect } from "vue";
import { useI18n } from "vue-i18n";

import gunflintFallback from "@/assets/images/gunflint.jpg?w=300&as=url";
import gunflintAvif from "@/assets/images/gunflint.jpg?w=300;500&format=avif&as=srcset";
import gunflintWebp from "@/assets/images/gunflint.jpg?w=300;500&format=webp&as=srcset";
import { useMeta } from "@/composables/useMeta";

const { t, locale } = useI18n();

useMeta({
  title: () => t("home"),
  description: () => t("home-meta-description"),
});

interface Link {
  text: string;
  href: string;
  /** Open in a new tab (external links, the resume PDF) instead of client-side navigation */
  newTab?: boolean;
}

const currentTime = ref("");

const links = computed<Link[]>(() => [
  { text: t("about"), href: "/about" },
  { text: t("blog"), href: "/blog" },
  { text: t("resume"), href: "/resume", newTab: true },
  { text: t("contact"), href: "/contact" },
  { text: t("github"), href: "https://github.com/seanmcbroom", newTab: true },
]);

const updateCurrentTime = () => {
  const dateTimeFormat = new Intl.DateTimeFormat([locale.value], {
    timeZone: "America/Chicago",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    // CST or CDT depending on the date (GMT-6/-5 in some locales)
    timeZoneName: "short",
  });

  currentTime.value = dateTimeFormat.format(new Date());
};

updateCurrentTime();

watch(locale, updateCurrentTime);

watchEffect(() => {
  const intervalId = setInterval(updateCurrentTime, 1000);

  return () => clearInterval(intervalId);
});
</script>
