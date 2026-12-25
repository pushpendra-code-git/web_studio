"use strict";

(() => {
  const copy = {
    en: {
      skip: "Skip to policy content",
      home: "The PCStudio home",
      backHome: "Back to The PCStudio",
      language: "Choose policy language",
      navigation: "Policies",
      privacy: "Privacy Policy",
      terms: "Terms",
      refund: "Refund Policy",
      loading: "Loading policy...",
      loadError: "The policy could not be loaded. Please refresh the page or contact The PCStudio.",
      unknownPolicy: "This policy does not exist. Choose one of the policy links above.",
      lastUpdated: "Last updated: {date}",
      notice: "This is an editable general draft, not legal advice. Review the policy details and applicable legal requirements before publishing.",
      contactHeading: "Contact",
      contactCopy: "For questions or requests about this policy, contact The PCStudio:",
      email: "Email: {value}",
      phone: "Phone: {value}",
      whatsapp: "WhatsApp support",
      themeLight: "Switch to light mode",
      themeDark: "Switch to dark mode",
      pageTitle: "{policy} — The PCStudio"
    },
    hi: {
      skip: "नीति की सामग्री पर जाएँ",
      home: "The PCStudio होम",
      backHome: "The PCStudio पर वापस जाएँ",
      language: "नीति की भाषा चुनें",
      navigation: "नीतियाँ",
      privacy: "गोपनीयता नीति",
      terms: "नियम और शर्तें",
      refund: "रिफ़ंड नीति",
      loading: "नीति लोड हो रही है…",
      loadError: "नीति लोड नहीं हो सकी। पेज फिर लोड करें या The PCStudio से संपर्क करें।",
      unknownPolicy: "यह नीति उपलब्ध नहीं है। ऊपर दिए गए नीति लिंक में से चुनें।",
      lastUpdated: "आखिरी बार अपडेट: {date}",
      notice: "यह संपादन योग्य सामान्य ड्राफ़्ट है, कानूनी सलाह नहीं। प्रकाशित करने से पहले नीति के विवरण और लागू कानूनी ज़रूरतों की समीक्षा करें।",
      contactHeading: "संपर्क करें",
      contactCopy: "इस नीति से जुड़े सवालों या अनुरोधों के लिए The PCStudio से संपर्क करें:",
      email: "ईमेल: {value}",
      phone: "फ़ोन: {value}",
      whatsapp: "WhatsApp सहायता",
      themeLight: "लाइट मोड करें",
      themeDark: "डार्क मोड करें",
      pageTitle: "{policy} — The PCStudio"
    }
  };

  const elements = {
    title: document.getElementById("policy-title"),
    updated: document.getElementById("policy-updated"),
    intro: document.getElementById("policy-intro"),
    notice: document.getElementById("policy-notice"),
    sections: document.getElementById("policy-sections"),
    error: document.getElementById("policy-error"),
    contactHeading: document.getElementById("policy-contact-heading"),
    contactCopy: document.getElementById("policy-contact-copy"),
    email: document.getElementById("policy-email-link"),
    phone: document.getElementById("policy-phone-link"),
    whatsapp: document.getElementById("policy-whatsapp-link")
  };
  const requestedPolicy = new URLSearchParams(window.location.search).get("policy");
  const policyNames = { privacy: "privacy", terms: "terms", refund: "refund" };
  let language = localStorage.getItem("pcstudio-language") === "en" ? "en" : "hi";
  let theme = localStorage.getItem("pcstudio-theme") === "dark" ? "dark" : "light";
  let policyData;

  function translate(key, values = {}) {
    const template = copy[language][key];
    if (typeof template !== "string") throw new Error(`Missing policy UI copy: ${key}`);
    return template.replace(/\{(\w+)\}/g, (match, name) => (
      Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match
    ));
  }

  function localized(value) {
    const text = value && value[language];
    if (typeof text !== "string" || !text.trim()) {
      throw new Error(`Policy text is missing for language: ${language}`);
    }
    return text;
  }

  function setContactLink(element, href, text) {
    if (!href) {
      element.hidden = true;
      element.removeAttribute("href");
      return;
    }
    element.href = href;
    element.textContent = text;
    element.hidden = false;
  }

  function renderContact() {
    const config = window.PCSTUDIO_CONFIG;
    if (!config) throw new Error("Brand configuration did not load.");

    const email = typeof config.CONTACT_EMAIL === "string" ? config.CONTACT_EMAIL.trim() : "";
    const phone = typeof config.CONTACT_PHONE === "string" ? config.CONTACT_PHONE.trim() : "";
    const phoneDigits = phone.replace(/\D/g, "");
    const whatsappUrl = typeof config.WHATSAPP_LINK === "string" && config.WHATSAPP_LINK
      ? new URL(config.WHATSAPP_LINK)
      : null;

    setContactLink(
      elements.email,
      /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email) ? `mailto:${email}` : "",
      translate("email", { value: email })
    );
    setContactLink(
      elements.phone,
      phoneDigits.length >= 7 && phoneDigits.length <= 15 ? `tel:${phone.replace(/[^\d+]/g, "")}` : "",
      translate("phone", { value: phone })
    );
    setContactLink(
      elements.whatsapp,
      whatsappUrl && ["http:", "https:"].includes(whatsappUrl.protocol) ? whatsappUrl.href : "",
      translate("whatsapp")
    );
  }

  function renderPolicy() {
    if (!policyData) return;
    const policy = policyData.policies[requestedPolicy];
    if (!policy) {
      throw new Error("The requested policy is not present in policies.json.");
    }

    elements.title.textContent = localized(policy.title);
    document.title = translate("pageTitle", { policy: elements.title.textContent });
    elements.updated.textContent = translate("lastUpdated", { date: policyData.lastUpdated });
    elements.intro.textContent = localized(policy.intro);
    elements.notice.textContent = localized(policyData.notice);
    elements.contactHeading.textContent = translate("contactHeading");
    elements.contactCopy.textContent = translate("contactCopy");
    elements.sections.replaceChildren();

    if (!Array.isArray(policy.sections) || policy.sections.length === 0) {
      throw new Error("The requested policy has no sections.");
    }
    for (const section of policy.sections) {
      const article = document.createElement("section");
      article.className = "policy-section";
      const heading = document.createElement("h2");
      heading.textContent = localized(section.heading);
      article.append(heading);
      if (!Array.isArray(section.paragraphs) || section.paragraphs.length === 0) {
        throw new Error("A policy section has no paragraphs.");
      }
      for (const paragraph of section.paragraphs) {
        const text = document.createElement("p");
        text.textContent = localized(paragraph);
        article.append(text);
      }
      elements.sections.append(article);
    }

    document.querySelectorAll("[data-policy-tab]").forEach((tab) => {
      if (tab.dataset.policyTab === requestedPolicy) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    });
    renderContact();
  }

  function applyLanguage() {
    document.documentElement.lang = language;
    document.querySelectorAll("[data-policy-copy]").forEach((element) => {
      const key = element.dataset.policyCopy;
      const text = translate(key);
      element.textContent = text;
    });
    document.querySelectorAll("[data-policy-copy-aria]").forEach((element) => {
      element.setAttribute("aria-label", translate(element.dataset.policyCopyAria));
    });
    document.querySelectorAll("[data-policy-language]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.policyLanguage === language));
    });
    const themeToggle = document.getElementById("policy-theme-toggle");
    const themeKey = theme === "dark" ? "themeLight" : "themeDark";
    themeToggle.textContent = theme === "dark" ? "☀" : "☾";
    themeToggle.setAttribute("aria-label", translate(themeKey));
    themeToggle.title = translate(themeKey);
    document.documentElement.dataset.theme = theme;
    elements.error.hidden = true;
    renderPolicy();
  }

  function showError(error) {
    console.error("Policy page failed to load:", error);
    elements.title.textContent = translate("privacy");
    elements.updated.textContent = "";
    elements.intro.textContent = "";
    elements.sections.replaceChildren();
    elements.error.textContent = error.message === "Unknown policy"
      ? translate("unknownPolicy")
      : translate("loadError");
    elements.error.hidden = false;
    document.querySelectorAll("[data-policy-tab]").forEach((tab) => tab.removeAttribute("aria-current"));
  }

  document.querySelectorAll("[data-policy-language]").forEach((button) => {
    button.addEventListener("click", () => {
      language = button.dataset.policyLanguage;
      localStorage.setItem("pcstudio-language", language);
      applyLanguage();
    });
  });
  document.getElementById("policy-theme-toggle").addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    localStorage.setItem("pcstudio-theme", theme);
    applyLanguage();
  });

  async function loadPolicy() {
    applyLanguage();
    if (!Object.prototype.hasOwnProperty.call(policyNames, requestedPolicy)) {
      showError(new Error("Unknown policy"));
      return;
    }
    const response = await fetch("/policies.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Policy data request failed with HTTP ${response.status}.`);
    policyData = await response.json();
    if (!policyData || typeof policyData.lastUpdated !== "string" || !policyData.policies) {
      throw new Error("Policy data has an invalid format.");
    }
    renderPolicy();
  }

  document.getElementById("policy-year").textContent = String(new Date().getFullYear());
  loadPolicy().catch(showError);
})();
