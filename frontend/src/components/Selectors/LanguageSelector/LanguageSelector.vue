<template>
  <label id="language-desc" for="language" class="sr-only"
    >Select Language</label
  >
  <!-- Shows the effective locale; picking one stores it as the user's preference -->
  <select
    id="language"
    aria-labelledby="language-desc"
    :value="i18n.locale.value"
    @change="
      (event: Event) => {
        clientSettings.locale = (event.target as HTMLSelectElement).value;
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
import { i18n } from "@/plugins/i18n";
import { clientSettings } from "@/store/client-settings";
import { getLocaleNativeName } from "@/utils/i18n";
</script>
