<template>
  <label id="language-desc" for="language" class="sr-only"
    >Select Language</label
  >
  <!-- Shows the page's language; picking one stores it as the user's preference and goes to
       the same page in that language -->
  <select
    id="language"
    aria-labelledby="language-desc"
    :value="i18n.locale.value"
    @change="
      (event: Event) => {
        select((event.target as HTMLSelectElement).value);
      }
    "
  >
    <option
      v-for="(item, index) in i18n.availableLocales"
      :key="index"
      :value="item"
    >
      {{ getLocaleNativeName(item) }}
    </option>
  </select>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";

import { i18n } from "@/plugins/i18n";
import { clientSettings } from "@/store/client-settings";
import { getLocaleNativeName } from "@/utils/i18n";
import { localizePath } from "@/utils/locale-path";

const route = useRoute();
const router = useRouter();

const select = (locale: string) => {
  clientSettings.locale = locale;
  void router.push({
    path: localizePath(route.path, locale),
    query: route.query,
    hash: route.hash,
  });
};
</script>
