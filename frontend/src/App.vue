<script setup lang="ts">
import { computed } from "vue";
import { RouterView, useRoute } from "vue-router";

import { Page } from "./components/Layout/Page";
import SiteHeader from "./components/Layout/SiteHeader.vue";

const route = useRoute();

/** The resume PDF and the editor use the whole window */
const framed = computed(
  () =>
    route.matched.length > 0 &&
    route.path !== "/resume" &&
    !route.path.startsWith("/admin"),
);
</script>

<template>
  <Page>
    <div :class="framed ? 'panel' : 'contents'">
      <SiteHeader v-if="framed" />

      <RouterView v-slot="{ Component }">
        <template v-if="Component">
          <Transition mode="out-in">
            <!-- Editor pages always start fresh (no stale form or unsaved state) -->
            <KeepAlive :exclude="/^Admin/">
              <Suspense>
                <!-- main content -->
                <component :is="Component"></component>

                <!-- loading state -->
                <template #fallback>
                  <h1>Loading...</h1>
                </template>
              </Suspense>
            </KeepAlive>
          </Transition>
        </template>
      </RouterView>
    </div>
  </Page>
</template>

<style scoped>
/* Every public page: one column as wide as the home photo, starting at the same height */
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: calc(560px + 32px);
  padding: clamp(16px, 13vh, 140px) 16px 64px;
}

@media (max-width: 640px) {
  .panel {
    padding-top: 24px;
  }
}
</style>
