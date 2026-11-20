import VueI18nPlugin from "@intlify/unplugin-vue-i18n/vite";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import vueJsx from "@vitejs/plugin-vue-jsx";
import { resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";
import {
  VueUseComponentsResolver,
  VueUseDirectiveResolver
} from "unplugin-vue-components/resolvers";
import Components from "unplugin-vue-components/vite";
import { defineConfig } from "vite";
import { imagetools } from "vite-imagetools";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueJsx(),
    VueI18nPlugin({
      runtimeOnly: true,
      compositionOnly: true,
      fullInstall: false,
      forceStringify: true,
      include: resolve("locales/**")
    }),
    tailwindcss(),
    imagetools(),
    // This plugin allows to autoimport Vue components
    Components({
      dts: "./types/components.d.ts",
      resolvers: [VueUseComponentsResolver(), VueUseDirectiveResolver()]
    })
  ],
  resolve: {
    alias: [
      {
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url))
      }
    ]
  },
  server: {
    proxy: {
      "^/(api|uploads)/": {
        target: "http://localhost:4882",
        changeOrigin: false,
        secure: false
      }
    }
  }
});
