import { useNavigatorLanguage, watchImmediate } from "@vueuse/core";
import { computed, watchEffect } from "vue";

import { CommonStore } from "@/store/super/common-store";

import { i18n } from "@/plugins/i18n";

/**
 * == INTERFACES AND TYPES ==
 * Casted typings for the CustomPrefs property of DisplayPreferencesDto
 */
export interface ClientSettingsState {
  locale: string;
}

class ClientSettingsStore extends CommonStore<ClientSettingsState> {
  private readonly _navigatorLanguage = useNavigatorLanguage();
  private readonly _BROWSER_LANGUAGE = computed<string>(() => {
    const rawString = this._navigatorLanguage.language.value ?? "";
    /**
     * Removes the culture info from the language string, so 'es-ES' is recognised as 'es'
     */
    const cleanString = rawString.split("-");

    return cleanString[0];
  });

  public set locale(newVal: ClientSettingsState["locale"]) {
    this._state.locale =
      i18n.availableLocales.includes(newVal) && newVal !== "auto"
        ? newVal
        : "auto";
  }

  public get locale(): ClientSettingsState["locale"] {
    return this._state.locale;
  }

  /**
   * Apply the effective locale. The stored preference stays "auto" (follow the browser)
   * until the user picks a language; an unsupported browser language falls back to the
   * default locale. ("auto" itself must never reach vue-i18n: Intl throws a RangeError on it.)
   */
  private readonly _updateLocale = (): void => {
    const browserLanguage = this._BROWSER_LANGUAGE.value;
    let effective = this.locale;

    if (effective === "auto") {
      effective = i18n.availableLocales.includes(browserLanguage)
        ? browserLanguage
        : String(i18n.fallbackLocale.value);
    }

    i18n.locale.value = effective;
    document.documentElement.lang = effective;
  };

  public constructor() {
    super(
      "clientSettings",
      {
        locale: "auto"
      },
      "localStorage"
    );

    /**
     * == WATCHERS ==
     */

    // Locale change
    watchEffect(() => {
      this._updateLocale();
    });
  }
}

export const clientSettings = new ClientSettingsStore();
