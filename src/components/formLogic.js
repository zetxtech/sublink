export const formLogicFn = (t, parseProxyServerNameserverPolicy) => {
  const SUBSCRIPTION_CLIENTS = {
    xray: "xray",
    singbox: "singbox",
    clash: "clash",
    surge: "surge",
  };

  function parseSurgeValue(rawValue = "") {
    const trimmed = rawValue.trim();
    if (trimmed === "") return "";
    const unquoted = trimmed.replace(/^"(.*)"$/, "$1");
    const lower = unquoted.toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
    if (/^-?\d+(\.\d+)?$/.test(unquoted)) {
      return Number(unquoted);
    }
    return unquoted;
  }

  function convertSurgeIniToJson(content) {
    const lines = content.split(/\r?\n/);
    const config = {};
    let currentSection = null;

    const ensureObject = (key) => {
      if (!config[key]) config[key] = {};
      return config[key];
    };

    const ensureArray = (key) => {
      if (!config[key]) config[key] = [];
      return config[key];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(";") || line.startsWith("#")) {
        continue;
      }
      const sectionMatch = line.match(/^\[(.+)]$/);
      if (sectionMatch) {
        currentSection = sectionMatch[1].trim();
        continue;
      }
      if (!currentSection) {
        continue;
      }
      const sectionName = currentSection.toLowerCase();
      if (sectionName === "general" || sectionName === "replica") {
        const equalsIndex = line.indexOf("=");
        if (equalsIndex === -1) continue;
        const key = line.slice(0, equalsIndex).trim();
        const value = line.slice(equalsIndex + 1).trim();
        if (!key) continue;
        const target = ensureObject(sectionName);
        target[key] = parseSurgeValue(value);
      } else if (sectionName === "proxy") {
        ensureArray("proxies").push(line);
      } else if (sectionName === "proxy group") {
        ensureArray("proxy-groups").push(line);
      } else if (sectionName === "rule") {
        ensureArray("rules").push(line);
      } else {
        ensureArray(sectionName).push(line);
      }
    }

    if (
      !config.general &&
      !config.replica &&
      !config.proxies &&
      !config["proxy-groups"]
    ) {
      throw new Error("Unable to parse Surge INI content");
    }

    return config;
  }

  function parseSurgeConfigInput(content) {
    const trimmed = content.trim();
    if (!trimmed) {
      throw new Error("Config content is empty");
    }
    try {
      return { configObject: JSON.parse(trimmed), convertedFromIni: false };
    } catch {
      const converted = convertSurgeIniToJson(content);
      return { configObject: converted, convertedFromIni: true };
    }
  }

  window.formData = function () {
    return {
      input: "",
      showHistorySidebar: false,
      showAdvanced: false,
      // Accordion states for each section (二级手风琴状态)
      accordionSections: {
        rules: true, // 规则选择 - 默认展开
        customRules: false, // 自定义规则
        general: false, // 通用设置
        baseConfig: false, // 基础配置
        ua: false, // User Agent
      },
      selectedRules: [],
      selectedPredefinedRule: "balanced",
      subconverterCopied: false,
      groupByCountry: false,
      includeAutoSelect: true,
      enableClashUI: false,
      externalController: "",
      externalUiDownloadUrl: "",
      proxyServerNameserverPolicy: "",
      proxyServerNameserverPolicyError: "",
      configType: "singbox",
      configEditor: "",
      savingConfig: false,
      currentConfigId: "",
      showSubscriptionParserModal: false,
      subscriptionUrlToParse: "",
      subscriptionUrlError: "",
      saveConfigText: "",
      savingConfigText: "",
      configContentRequiredText: "",
      configSaveFailedText: "",
      configValidationState: "",
      configValidationMessage: "",
      customUA: "",
      loading: false,
      generatedLinks: null,
      shortenedLinks: null,
      shortening: false,
      customShortCode: "",
      parsingUrl: false,
      parseDebounceTimer: null,

      conversionHistory: [],
      historyMaxItems: 50,

      rawConfigLoading: false,
      rawConfigText: "",
      // These will be populated from window.APP_TRANSLATIONS
      processingText: "",
      convertText: "",
      shortenLinksText: "",
      shorteningText: "",
      showFullLinksText: "",

      init() {
        // Load translations
        if (window.APP_TRANSLATIONS) {
          this.processingText = window.APP_TRANSLATIONS.processing;
          this.convertText = window.APP_TRANSLATIONS.convert;
          this.shortenLinksText = window.APP_TRANSLATIONS.shortenLinks;
          this.shorteningText = window.APP_TRANSLATIONS.shortening;
          this.showFullLinksText = window.APP_TRANSLATIONS.showFullLinks;
          this.saveConfigText = window.APP_TRANSLATIONS.saveConfig;
          this.savingConfigText = window.APP_TRANSLATIONS.savingConfig;
          this.configContentRequiredText =
            window.APP_TRANSLATIONS.configContentRequired;
          this.configSaveFailedText = window.APP_TRANSLATIONS.configSaveFailed;
        }

        // Load saved data
        this.input = localStorage.getItem("inputTextarea") || "";
        this.showAdvanced = localStorage.getItem("advancedToggle") === "true";
        this.groupByCountry = localStorage.getItem("groupByCountry") === "true";
        this.includeAutoSelect =
          localStorage.getItem("includeAutoSelect") !== "false";
        this.enableClashUI = localStorage.getItem("enableClashUI") === "true";
        this.externalController =
          localStorage.getItem("externalController") || "";
        this.externalUiDownloadUrl =
          localStorage.getItem("externalUiDownloadUrl") || "";
        this.proxyServerNameserverPolicy = localStorage.getItem("proxyServerNameserverPolicy") || "";
        this.customUA = localStorage.getItem("userAgent") || "";
        this.configEditor = localStorage.getItem("configEditor") || "";
        this.configType = localStorage.getItem("configType") || "singbox";
        this.customShortCode = localStorage.getItem("customShortCode") || "";

        const savedPredefinedRule = localStorage.getItem(
          "selectedPredefinedRule",
        );
        if (savedPredefinedRule) {
          this.selectedPredefinedRule = savedPredefinedRule;
        }

        const savedSelectedRules = localStorage.getItem("selectedRules");
        if (savedSelectedRules) {
          try {
            const parsed = JSON.parse(savedSelectedRules);
            if (Array.isArray(parsed)) {
              this.selectedRules = parsed;
              if (!savedPredefinedRule) {
                this.selectedPredefinedRule = "custom";
              }
            }
          } catch {
            // ignore
          }
        }

        const initialUrlParams = new URLSearchParams(window.location.search);
        this.currentConfigId = initialUrlParams.get("configId") || "";
        if (this.currentConfigId) {
          this.loadStoredConfig(this.currentConfigId).catch((error) => {
            console.warn("Failed to load initial base config:", error);
          });
        }

        // Load accordion states
        const savedAccordion = localStorage.getItem("accordionSections");
        if (savedAccordion) {
          try {
            this.accordionSections = JSON.parse(savedAccordion);
          } catch (e) {
            // If parsing fails, keep defaults
          }
        }

        // Initialize rules
        if (
          this.selectedPredefinedRule &&
          this.selectedPredefinedRule !== "custom"
        ) {
          this.applyPredefinedRule();
        } else if (
          !Array.isArray(this.selectedRules) ||
          this.selectedRules.length === 0
        ) {
          this.selectedPredefinedRule = "balanced";
          this.applyPredefinedRule();
        }

        this.loadHistory();

        // Watchers to save state
        this.$watch("input", (val) => {
          localStorage.setItem("inputTextarea", val);
          this.handleInputChange(val);
        });
        this.$watch("showAdvanced", (val) =>
          localStorage.setItem("advancedToggle", val),
        );
        this.$watch("selectedPredefinedRule", (val) =>
          localStorage.setItem("selectedPredefinedRule", val),
        );
        this.$watch(
          "selectedRules",
          (val) =>
            localStorage.setItem("selectedRules", JSON.stringify(val || [])),
          { deep: true },
        );
        this.$watch("groupByCountry", (val) =>
          localStorage.setItem("groupByCountry", val),
        );
        this.$watch("includeAutoSelect", (val) =>
          localStorage.setItem("includeAutoSelect", val),
        );
        this.$watch("enableClashUI", (val) =>
          localStorage.setItem("enableClashUI", val),
        );
        this.$watch("externalController", (val) =>
          localStorage.setItem("externalController", val),
        );
        this.$watch("externalUiDownloadUrl", (val) =>
          localStorage.setItem("externalUiDownloadUrl", val),
        );
        this.$watch("proxyServerNameserverPolicy", (val) => { localStorage.setItem("proxyServerNameserverPolicy", val); this.proxyServerNameserverPolicyError = ""; });
        this.$watch("customUA", (val) =>
          localStorage.setItem("userAgent", val),
        );
        this.$watch("configEditor", (val) => {
          localStorage.setItem("configEditor", val);
          this.resetConfigValidation();
        });
        this.$watch("configType", (val) => {
          localStorage.setItem("configType", val);
          this.resetConfigValidation();
        });
        this.$watch("customShortCode", (val) =>
          localStorage.setItem("customShortCode", val),
        );
        this.$watch(
          "accordionSections",
          (val) =>
            localStorage.setItem("accordionSections", JSON.stringify(val)),
          { deep: true },
        );
      },

      loadHistory() {
        try {
          const raw = localStorage.getItem("sublink_conversion_history_v1");
          if (!raw) {
            this.conversionHistory = [];
            return;
          }
          const parsed = JSON.parse(raw);
          this.conversionHistory = Array.isArray(parsed) ? parsed : [];
        } catch {
          this.conversionHistory = [];
        }
      },

      saveHistory() {
        try {
          localStorage.setItem(
            "sublink_conversion_history_v1",
            JSON.stringify(this.conversionHistory || []),
          );
        } catch (e) {
          console.warn("Failed to save conversion history", e);
        }
      },

      formatHistoryLabel(date) {
        const pad = (n) => String(n).padStart(2, "0");
        const yyyy = date.getFullYear();
        const mm = pad(date.getMonth() + 1);
        const dd = pad(date.getDate());
        const hh = pad(date.getHours());
        const mi = pad(date.getMinutes());
        return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
      },

      buildGeneratedLinks(queryString) {
        const origin = window.location.origin;
        const baseParams = new URLSearchParams(queryString || "");

        return Object.fromEntries(
          Object.entries(SUBSCRIPTION_CLIENTS).map(([type, client]) => {
            const params = new URLSearchParams(baseParams);
            params.set("client", client);
            return [type, `${origin}/${type}?${params.toString()}`];
          }),
        );
      },

      addHistoryEntry(entry) {
        const now = new Date();
        const item = {
          id: `${now.getTime()}-${Math.random().toString(16).slice(2)}`,
          label: this.formatHistoryLabel(now),
          createdAt: now.toISOString(),
          ...entry,
        };

        this.conversionHistory = [
          item,
          ...(this.conversionHistory || []),
        ].slice(0, this.historyMaxItems);
        this.saveHistory();
      },

      removeHistoryEntry(id) {
        this.conversionHistory = (this.conversionHistory || []).filter(
          (item) => item?.id !== id,
        );
        this.saveHistory();
      },

      clearHistory() {
        this.conversionHistory = [];
        this.saveHistory();
      },

      restoreHistoryEntry(id) {
        const item = (this.conversionHistory || []).find(
          (entry) => entry?.id === id,
        );
        if (!item) return;

        const state = item.state || {};
        if (typeof state.input === "string") this.input = state.input;
        if (typeof state.customUA === "string") this.customUA = state.customUA;
        if (typeof state.selectedPredefinedRule === "string")
          this.selectedPredefinedRule = state.selectedPredefinedRule;
        if (Array.isArray(state.selectedRules))
          this.selectedRules = state.selectedRules;
        if (typeof state.groupByCountry === "boolean")
          this.groupByCountry = state.groupByCountry;
        if (typeof state.includeAutoSelect === "boolean")
          this.includeAutoSelect = state.includeAutoSelect;
        if (typeof state.enableClashUI === "boolean")
          this.enableClashUI = state.enableClashUI;
        if (typeof state.externalController === "string")
          this.externalController = state.externalController;
        if (typeof state.externalUiDownloadUrl === "string")
          this.externalUiDownloadUrl = state.externalUiDownloadUrl;
        this.proxyServerNameserverPolicy = typeof state.proxyServerNameserverPolicy === "string" ? state.proxyServerNameserverPolicy : "";
        if (typeof state.configType === "string")
          this.configType = state.configType;
        if (typeof state.configEditor === "string")
          this.configEditor = state.configEditor;
        if (typeof state.currentConfigId === "string") {
          this.currentConfigId = state.currentConfigId;
          this.updateConfigIdInUrl(state.currentConfigId || null);
        }

        if (Array.isArray(state.customRules)) {
          window.dispatchEvent(
            new CustomEvent("restore-custom-rules", {
              detail: { rules: state.customRules },
            }),
          );
        }

        this.showAdvanced = true;
        this.shortenedLinks = null;
        if (typeof item.queryString === "string" && item.queryString) {
          this.generatedLinks = this.buildGeneratedLinks(item.queryString);
        } else {
          this.generatedLinks = null;
        }
      },

      toggleAccordion(section) {
        this.accordionSections[section] = !this.accordionSections[section];
      },

      applyPredefinedRule() {
        if (this.selectedPredefinedRule === "custom") return;

        // PREDEFINED_RULE_SETS will be injected globally
        const rules = window.PREDEFINED_RULE_SETS;
        if (rules && rules[this.selectedPredefinedRule]) {
          this.selectedRules = rules[this.selectedPredefinedRule];
        }
      },

      getSubconverterUrl() {
        const origin = window.location.origin;
        const params = new URLSearchParams();

        // Use preset name directly if a predefined rule set is selected
        if (
          this.selectedPredefinedRule &&
          this.selectedPredefinedRule !== "custom"
        ) {
          params.append("selectedRules", this.selectedPredefinedRule);
        } else if (this.selectedPredefinedRule === "custom") {
          params.append("selectedRules", JSON.stringify(this.selectedRules));
        }

        if (!this.includeAutoSelect) {
          params.append("include_auto_select", "false");
        }

        if (this.groupByCountry) {
          params.append("group_by_country", "true");
        }

        // Include lang parameter so subconverter gets correct group names
        const appLang = window.APP_LANG || "zh-CN";
        if (appLang !== "zh-CN") {
          params.append("lang", appLang);
        }

        const queryString = params.toString();
        return (
          origin + "/subconverter" + (queryString ? "?" + queryString : "")
        );
      },

      copySubconverterUrl() {
        const url = this.getSubconverterUrl();
        window.copyTextToClipboard(url)
          .then(() => {
            this.subconverterCopied = true;
            setTimeout(() => (this.subconverterCopied = false), 2000);
          })
          .catch(() => {});
      },

      resetConfigValidation() {
        this.configValidationState = "";
        this.configValidationMessage = "";
      },

      async saveBaseConfig() {
        const content = (this.configEditor || "").trim();
        if (!content) {
          alert(
            this.configContentRequiredText ||
              window.APP_TRANSLATIONS.configContentRequired,
          );
          return;
        }

        let payloadContent = this.configEditor;
        if (this.configType === "surge") {
          try {
            const { configObject } = parseSurgeConfigInput(this.configEditor);
            payloadContent = JSON.stringify(configObject);
          } catch (parseError) {
            const prefix =
              window.APP_TRANSLATIONS.configValidationError ||
              "Config validation error:";
            alert(`${prefix} ${parseError?.message || ""}`.trim());
            return;
          }
        }

        this.savingConfig = true;
        try {
          const response = await fetch("/config", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              type: this.configType,
              content: payloadContent,
            }),
          });
          const responseText = await response.text();
          if (!response.ok) {
            throw new Error(
              responseText || response.statusText || "Request failed",
            );
          }
          const configId = responseText.trim();
          if (!configId) {
            throw new Error("Missing config ID");
          }
          this.currentConfigId = configId;
          this.updateConfigIdInUrl(configId);

          const successMessage =
            window.APP_TRANSLATIONS.saveConfigSuccess ||
            "Configuration saved successfully!";
          alert(`${successMessage}\nID: ${configId}`);
        } catch (error) {
          console.error("Failed to save base config:", error);
          const errorPrefix =
            this.configSaveFailedText ||
            window.APP_TRANSLATIONS.configSaveFailed ||
            "Failed to save configuration";
          alert(`${errorPrefix}: ${error?.message || "Unknown error"}`);
        } finally {
          this.savingConfig = false;
        }
      },

      validateBaseConfig() {
        const content = (this.configEditor || "").trim();
        if (!content) {
          this.configValidationState = "error";
          this.configValidationMessage =
            this.configContentRequiredText ||
            window.APP_TRANSLATIONS.configContentRequired;
          return;
        }

        try {
          if (this.configType === "clash") {
            if (!window.jsyaml || !window.jsyaml.load) {
              throw new Error(
                window.APP_TRANSLATIONS.parserUnavailable ||
                  "Parser unavailable. Please refresh and try again.",
              );
            }
            window.jsyaml.load(content);
            this.configValidationState = "success";
            this.configValidationMessage =
              window.APP_TRANSLATIONS.validYamlConfig || "YAML config is valid";
          } else if (this.configType === "surge") {
            parseSurgeConfigInput(this.configEditor);
            this.configValidationState = "success";
            this.configValidationMessage =
              window.APP_TRANSLATIONS.validJsonConfig || "JSON config is valid";
          } else {
            JSON.parse(content);
            this.configValidationState = "success";
            this.configValidationMessage =
              window.APP_TRANSLATIONS.validJsonConfig || "JSON config is valid";
          }
        } catch (error) {
          this.configValidationState = "error";
          const prefix =
            window.APP_TRANSLATIONS.configValidationError ||
            "Config validation error: ";
          this.configValidationMessage = `${prefix}${error?.message || ""}`;
        }
      },

      clearBaseConfig() {
        if (confirm(window.APP_TRANSLATIONS.confirmClearConfig)) {
          this.configEditor = "";
          localStorage.removeItem("configEditor");
          this.currentConfigId = "";
          this.updateConfigIdInUrl(null);
        }
      },

      clearAll() {
        if (confirm(window.APP_TRANSLATIONS.confirmClearAll)) {
          this.input = "";
          this.generatedLinks = null;
          this.shortenedLinks = null;
          this.customShortCode = "";
          // Also clear from localStorage
          localStorage.removeItem("customShortCode");
        }
      },

      openSubscriptionParserModal() {
        const currentInput = (this.input || "").trim();
        this.subscriptionUrlToParse = this.isSubscriptionUrl(currentInput)
          ? currentInput
          : "";
        this.subscriptionUrlError = "";
        this.showSubscriptionParserModal = true;

        setTimeout(() => {
          const element = document.getElementById("subscription-url-parser-input");
          if (element) {
            element.focus();
            element.select();
          }
        }, 0);
      },

      closeSubscriptionParserModal() {
        if (this.parsingUrl) {
          return;
        }
        this.showSubscriptionParserModal = false;
        this.subscriptionUrlError = "";
      },

      async parseSubscriptionUrlFromModal() {
        const value = (this.subscriptionUrlToParse || "").trim();
        const invalidMessage =
          window.APP_TRANSLATIONS?.invalidSubscriptionUrl ||
          "请输入有效的结果链接或短链接";

        if (!this.isSubscriptionUrl(value)) {
          this.subscriptionUrlError = invalidMessage;
          return;
        }

        this.subscriptionUrlError = "";
        const parsed = await this.tryParseSubscriptionUrl(value, { silent: false });
        if (parsed) {
          this.showSubscriptionParserModal = false;
          this.subscriptionUrlToParse = "";
        }
      },

      resetParsedFormState() {
        this.generatedLinks = null;
        this.shortenedLinks = null;
        this.groupByCountry = false;
        this.includeAutoSelect = true;
        this.enableClashUI = false;
        this.externalController = "";
        this.externalUiDownloadUrl = "";
        this.proxyServerNameserverPolicy = "";
        this.customUA = "";
        this.selectedPredefinedRule = "balanced";
        this.applyPredefinedRule();
        this.currentConfigId = "";
        this.configType = "singbox";
        this.configEditor = "";
        this.updateConfigIdInUrl(null);
        window.dispatchEvent(
          new CustomEvent("restore-custom-rules", {
            detail: { rules: [] },
          }),
        );
      },

      getMatchingPredefinedRule(selectedRules = []) {
        const rules = window.PREDEFINED_RULE_SETS || {};
        const target = JSON.stringify(Array.isArray(selectedRules) ? selectedRules : []);

        for (const [presetName, presetRules] of Object.entries(rules)) {
          if (JSON.stringify(presetRules) === target) {
            return presetName;
          }
        }

        return "custom";
      },

      async loadStoredConfig(configId) {
        if (!configId) {
          this.currentConfigId = "";
          this.configType = "singbox";
          this.configEditor = "";
          this.updateConfigIdInUrl(null);
          return true;
        }

        const response = await fetch(`/config?id=${encodeURIComponent(configId)}`);
        if (!response.ok) {
          throw new Error(await response.text());
        }

        const data = await response.json();
        this.currentConfigId = data.id || configId;
        this.configType = data.type || "singbox";
        this.configEditor = typeof data.content === "string" ? data.content : "";
        this.updateConfigIdInUrl(this.currentConfigId);
        return true;
      },

      updateConfigIdInUrl(configId) {
        const url = new URL(window.location.href);
        if (configId) {
          url.searchParams.set("configId", configId);
        } else {
          url.searchParams.delete("configId");
        }
        window.history.replaceState(
          {},
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
      },

      validateProxyServerNameserverPolicy() {
        this.proxyServerNameserverPolicyError = "";
        if (!this.proxyServerNameserverPolicy.trim()) return true;
        try { parseProxyServerNameserverPolicy(this.proxyServerNameserverPolicy, window.jsyaml.load); return true; }
        catch { this.proxyServerNameserverPolicyError = window.APP_TRANSLATIONS.proxyServerDnsPolicyInvalid; return false; }
      },

      async submitForm() {
        if (!this.validateProxyServerNameserverPolicy()) return;
        this.loading = true;
        this.shortenedLinks = null; // Reset shortened links when generating new links
        try {
          // Get custom rules from the child component via the hidden input
          const customRulesInput = document.querySelector(
            'input[name="customRules"]',
          );
          const customRules =
            customRulesInput && customRulesInput.value
              ? JSON.parse(customRulesInput.value)
              : [];

          // Construct URLs
          const origin = window.location.origin;
          const params = new URLSearchParams();
          params.append("config", this.input);
          params.append("ua", this.customUA);
          params.append("selectedRules", JSON.stringify(this.selectedRules));
          params.append("customRules", JSON.stringify(customRules));
          if (this.proxyServerNameserverPolicy.trim()) params.append("proxy_server_nameserver_policy", this.proxyServerNameserverPolicy);

          if (this.groupByCountry) params.append("group_by_country", "true");
          if (!this.includeAutoSelect)
            params.append("include_auto_select", "false");
          if (this.enableClashUI) params.append("enable_clash_ui", "true");
          if (this.externalController)
            params.append("external_controller", this.externalController);
          if (this.externalUiDownloadUrl)
            params.append(
              "external_ui_download_url",
              this.externalUiDownloadUrl,
            );

          // Add configId if present in URL
          const urlParams = new URLSearchParams(window.location.search);
          const configId = this.currentConfigId || urlParams.get("configId");
          if (configId) {
            params.append("configId", configId);
          }

          const queryString = params.toString();

          this.generatedLinks = this.buildGeneratedLinks(queryString);

          this.addHistoryEntry({
            queryString,
            sourceCount: (this.input || '').split('\n').filter(l => l.trim()).length,
            state: {
              input: this.input,
              selectedPredefinedRule: this.selectedPredefinedRule,
              selectedRules: this.selectedRules,
              customRules,
              groupByCountry: this.groupByCountry,
              includeAutoSelect: this.includeAutoSelect,
              enableClashUI: this.enableClashUI,
              externalController: this.externalController,
              externalUiDownloadUrl: this.externalUiDownloadUrl,
              proxyServerNameserverPolicy: this.proxyServerNameserverPolicy,
              customUA: this.customUA,
              configType: this.configType,
              configEditor: this.configEditor,
              currentConfigId: this.currentConfigId,
            },
          });

          // Scroll to results
          setTimeout(() => {
            const resultsDiv = document.querySelector(".mt-12");
            if (resultsDiv) {
              resultsDiv.scrollIntoView({ behavior: "smooth" });
            }
          }, 100);
        } catch (error) {
          console.error("Error generating links:", error);
          alert(window.APP_TRANSLATIONS.errorGeneratingLinks);
        } finally {
          this.loading = false;
        }
      },

      getRawConfigUrl() {
        const origin = window.location.origin;
        const baseLink = (this.shortenedLinks || this.generatedLinks)?.singbox;
        const inputLink = (this.input || "").trim();

        if (baseLink) {
          return `${origin}/raw?url=${encodeURIComponent(baseLink)}`;
        }

        if (this.isSubscriptionUrl(inputLink)) {
          return `${origin}/raw?url=${encodeURIComponent(inputLink)}`;
        }

        return "";
      },

      async shortenLinks() {
        // Check if links are already shortened
        if (this.shortenedLinks) {
          alert(window.APP_TRANSLATIONS.alreadyShortened);
          return;
        }

        if (!this.generatedLinks) {
          return;
        }

        this.shortening = true;
        try {
          const origin = window.location.origin;
          const shortened = {};

          // Use custom short code if provided, otherwise let backend generate it once
          let shortCode = this.customShortCode.trim();
          let isFirstRequest = true;

          // Shorten each link type
          for (const [type, url] of Object.entries(this.generatedLinks)) {
            try {
              let apiUrl = `${origin}/shorten-v2?url=${encodeURIComponent(url)}`;

              // For the first request, either use custom code or let backend generate
              // For subsequent requests, use the code from first request
              if (shortCode) {
                apiUrl += `&shortCode=${encodeURIComponent(shortCode)}`;
              }

              const response = await fetch(apiUrl);
              if (!response.ok) {
                throw new Error(`Failed to shorten ${type} link`);
              }
              const returnedCode = await response.text();

              // If this is the first request and no custom code was provided,
              // use the backend-generated code for all subsequent requests
              if (isFirstRequest && !shortCode) {
                shortCode = returnedCode;
              }
              isFirstRequest = false;

              // Map types to their corresponding path prefixes
              const prefixMap = {
                xray: "x",
                singbox: "b",
                clash: "c",
                surge: "s",
              };

              shortened[type] = `${origin}/${prefixMap[type]}/${returnedCode}`;
            } catch (error) {
              console.error(`Error shortening ${type} link:`, error);
              throw error;
            }
          }

          this.shortenedLinks = shortened;
        } catch (error) {
          console.error("Error shortening links:", error);
          alert(window.APP_TRANSLATIONS.shortenFailed);
        } finally {
          this.shortening = false;
        }
      },

      // Handle input change with debounce
      handleInputChange(val) {
        // Clear previous timer
        if (this.parseDebounceTimer) {
          clearTimeout(this.parseDebounceTimer);
        }

        // If input is empty, don't try to parse
        if (!val || !val.trim()) {
          return;
        }

        // Debounce for 500ms
        this.parseDebounceTimer = setTimeout(() => {
          this.tryParseSubscriptionUrl(val.trim(), { silent: true });
        }, 500);
      },

      // Check if input looks like a subscription URL
      isSubscriptionUrl(text) {
        // Check if it's a single line URL (not multiple lines)
        if (text.includes("\n")) {
          return false;
        }

        try {
          const url = new URL(text);
          // Check if it matches our short link pattern: /[bcxs]/[code]
          const pathMatch = url.pathname.match(
            /^\/([bcxs])\/([a-zA-Z0-9_-]+)$/,
          );
          if (pathMatch) {
            return true;
          }

          // Check if it's a full subscription URL with query params
          const fullMatch = url.pathname.match(
            /^\/(singbox|clash|xray|surge)$/,
          );
          if (fullMatch && url.search) {
            return true;
          }

          return false;
        } catch {
          return false;
        }
      },

      // Try to parse subscription URL
      async tryParseSubscriptionUrl(text, options = {}) {
        if (!this.isSubscriptionUrl(text)) {
          return false;
        }

        this.parsingUrl = true;
        try {
          let urlToParse;

          try {
            urlToParse = new URL(text);
          } catch {
            return false;
          }

          // Check if it's a short link
          const shortMatch = urlToParse.pathname.match(
            /^\/([bcxs])\/([a-zA-Z0-9_-]+)$/,
          );

          if (shortMatch) {
            // It's a short link, resolve it first
            const response = await fetch(
              `/resolve?url=${encodeURIComponent(text)}`,
            );
            if (!response.ok) {
              console.warn("Failed to resolve short URL");
              return false;
            }

            const data = await response.json();
            if (!data.originalUrl) {
              console.warn("No original URL returned");
              return false;
            }

            urlToParse = new URL(data.originalUrl);
          }

          // Now parse the full URL and populate form
          await this.populateFormFromUrl(urlToParse);

          return true;
        } catch (error) {
          console.error("Error parsing subscription URL:", error);
          if (!options.silent) {
            const prefix =
              window.APP_TRANSLATIONS?.parseConfigFailed ||
              "解析结果链接失败";
            alert(`${prefix}: ${error?.message || "Unknown error"}`);
          }
          return false;
        } finally {
          this.parsingUrl = false;
        }
      },

      // Populate form fields from parsed URL
      async populateFormFromUrl(url) {
        const params = new URLSearchParams(url.search);
        this.resetParsedFormState();

        // Extract config (the original subscription URLs)
        const config = params.get("config");
        if (config) {
          this.input = config;
        }

        // Extract selectedRules
        const selectedRules = params.get("selectedRules");
        if (selectedRules) {
          try {
            const parsed = JSON.parse(selectedRules);
            if (Array.isArray(parsed)) {
              this.selectedRules = parsed;
              this.selectedPredefinedRule = this.getMatchingPredefinedRule(parsed);
            }
          } catch (e) {
            console.warn("Failed to parse selectedRules:", e);
          }
        }

        // Extract customRules
        const customRules = params.get("customRules");
        if (customRules) {
          try {
            const parsed = JSON.parse(customRules);
            if (Array.isArray(parsed) && parsed.length > 0) {
              // Dispatch custom event for CustomRules component to listen
              window.dispatchEvent(
                new CustomEvent("restore-custom-rules", {
                  detail: { rules: parsed },
                }),
              );
            }
          } catch (e) {
            console.warn("Failed to parse customRules:", e);
          }
        }

        // Extract other parameters
        this.proxyServerNameserverPolicy = params.get("proxy_server_nameserver_policy") || "";
        this.groupByCountry = params.get("group_by_country") === "true";
        this.includeAutoSelect = params.get("include_auto_select") !== "false";
        this.enableClashUI = params.get("enable_clash_ui") === "true";

        const externalController = params.get("external_controller");
        if (externalController) {
          this.externalController = externalController;
        }

        const externalUiDownloadUrl = params.get("external_ui_download_url");
        if (externalUiDownloadUrl) {
          this.externalUiDownloadUrl = externalUiDownloadUrl;
        }

        const ua = params.get("ua");
        if (ua) {
          this.customUA = ua;
        }

        const configId = params.get("configId");
        if (configId) {
          await this.loadStoredConfig(configId);
        }

        // Expand advanced options if any advanced settings are present
        if (
          selectedRules ||
          customRules ||
          this.groupByCountry ||
          this.enableClashUI ||
          this.proxyServerNameserverPolicy ||
          externalController ||
          externalUiDownloadUrl ||
          ua ||
          configId
        ) {
          this.showAdvanced = true;
        }
      },
    };
  };
};
