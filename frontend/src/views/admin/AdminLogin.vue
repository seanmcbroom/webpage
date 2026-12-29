<script setup lang="ts">
import "./admin.css";

import { nextTick, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { login } from "@/api/admin";
import { ApiError } from "@/api/client";
import { useMeta } from "@/composables/useMeta";
import { checkSession, setSession } from "@/store/admin-session";

defineOptions({ name: "AdminLogin" });

const route = useRoute();
const router = useRouter();

const password = ref("");
const busy = ref(false);
const error = ref("");
const checked = ref(false);
const notConfigured = ref(false);
const passwordInput = ref<HTMLInputElement>();

useMeta({ title: "sign in" });

/** Where to go after signing in; only editor pages, never another site */
const next = () => {
  const target = route.query.next;

  return typeof target === "string" && target.startsWith("/admin")
    ? target
    : "/admin";
};

onMounted(async () => {
  try {
    const status = await checkSession();

    if (status.admin) {
      await router.replace(next());

      return;
    }

    notConfigured.value = !status.enabled;
  } catch {
    error.value = "Couldn't reach the server. Is the backend running?";
  }

  checked.value = true;
  await nextTick();
  passwordInput.value?.focus();
});

const submit = async () => {
  busy.value = true;
  error.value = "";

  try {
    setSession(await login(password.value));
    await router.replace(next());
  } catch (e) {
    error.value =
      e instanceof ApiError
        ? e.message
        : "Couldn't reach the server. Is the backend running?";
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <div class="flex flex-col my-auto w-full max-w-[320px] px-4 space-y-4">
    <h1 class="text-2xl font-bold">sign in</h1>

    <template v-if="!checked"></template>

    <template v-else-if="notConfigured">
      <p class="text-sm text-gray-700">
        The editor isn't set up on this server yet. Run
        <code>npm run hash-password -w backend</code> and set the
        <code>ADMIN_PASSWORD_HASH</code> and <code>SESSION_SECRET</code> it
        prints as environment variables (in development:
        <code>backend/.env</code>), then restart the backend.
      </p>
    </template>

    <form v-else class="space-y-3" @submit.prevent="submit">
      <!-- Lets password managers file the password under a name -->
      <input
        type="text"
        name="username"
        autocomplete="username"
        value="admin"
        class="hidden"
        readonly
        tabindex="-1"
        aria-hidden="true"
      />
      <div>
        <label class="admin-label" for="password">password</label>
        <input
          id="password"
          ref="passwordInput"
          v-model="password"
          class="admin-input"
          type="password"
          autocomplete="current-password"
          required
        />
      </div>

      <p v-if="error" class="admin-error" role="alert">{{ error }}</p>

      <button class="admin-btn primary" type="submit" :disabled="busy">
        {{ busy ? "signing in…" : "sign in" }}
      </button>
    </form>

    <RouterLink to="/" class="text-sm">back to the site</RouterLink>
  </div>
</template>
