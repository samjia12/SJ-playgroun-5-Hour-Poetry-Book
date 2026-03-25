(function () {
  // Config

  const CONFIG = {
    defaultTheme: "dusk",
    defaultScene: "Road",
    defaultDuration: "About five hours of quiet distance",
    defaultMood: "editorial calm",
    defaultAmbient: "clear",
    defaultNote: "Best opened when the road is already loosening the week.",
    defaultImagePrompt: "Creative notes are not available for this page.",
    defaultImageWidth: 1600,
    defaultImageHeight: 1000,
    toastDuration: 2200,
    storageKeys: {
      theme: "poetry-book-theme",
      route: "poetry-book-last-route"
    },
    routes: {
      cover: "#cover",
      end: "#end"
    },
    speech: {
      lang: "en-US",
      rate: 0.92,
      pitch: 1.02,
      volume: 1
    },
    pointerThreshold: 6,
    neighborImageRange: 1,
    motionQuery: "(prefers-reduced-motion: reduce)"
  };

  // State

  const state = {
    poems: [],
    invalidEntries: [],
    currentIndex: 0,
    currentView: "cover",
    currentTheme: CONFIG.defaultTheme,
    currentHash: "",
    overviewOpen: false,
    lastFocusedElement: null,
    isDragging: false,
    suppressClick: false,
    toastTimer: null,
    rafId: 0,
    speechSupported:
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      "SpeechSynthesisUtterance" in window,
    activePoemId: null,
    activeUtterance: null,
    isPaused: false,
    voice: null,
    reduceMotion:
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia(CONFIG.motionQuery).matches,
    selectedQuoteText: "",
    selectedQuoteIndex: null,
    pageNodes: [],
    imageNodes: [],
    overviewNodes: []
  };

  // DOM refs

  const refs = {
    body: document.body,
    hero: document.getElementById("cover"),
    bookSection: document.getElementById("poetry-book"),
    closing: document.getElementById("end"),
    bookTrack: document.getElementById("book-track"),
    overviewDrawer: document.getElementById("overview-drawer"),
    overviewList: document.getElementById("overview-list"),
    openOverview: document.getElementById("open-overview"),
    closeOverview: document.getElementById("close-overview"),
    openBook: document.getElementById("open-book"),
    themeToggle: document.getElementById("theme-toggle"),
    chromeThemeToggle: document.getElementById("chrome-theme-toggle"),
    prevPage: document.getElementById("prev-page"),
    nextPage: document.getElementById("next-page"),
    shufflePage: document.getElementById("shuffle-page"),
    startAgain: document.getElementById("start-again"),
    shareBook: document.getElementById("share-book"),
    pageCurrent: document.getElementById("page-current"),
    pageTotal: document.getElementById("page-total"),
    currentScene: document.getElementById("current-scene"),
    currentDuration: document.getElementById("current-duration"),
    chromeIndex: document.getElementById("chrome-index"),
    chromeTitle: document.getElementById("chrome-title"),
    progressLine: document.getElementById("progress-line"),
    speechStatus: document.getElementById("speech-status"),
    pageStatus: document.getElementById("page-status"),
    toast: document.getElementById("toast")
  };

  if (!refs.bookTrack || !refs.bookSection || !refs.hero || !refs.closing) {
    return;
  }

  // Utility helpers

  function formatIndex(value) {
    return String(value).padStart(2, "0");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
  }

  function normalizeString(value, fallback) {
    return isNonEmptyString(value) ? value.trim() : fallback;
  }

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      return false;
    }

    return true;
  }

  function resolveBehavior(behavior) {
    if (behavior) {
      return behavior;
    }

    return state.reduceMotion ? "auto" : "smooth";
  }

  function getPoemHash(index) {
    return "#poem-" + formatIndex(index + 1);
  }

  function getViewHash(view) {
    if (view === "cover") {
      return CONFIG.routes.cover;
    }

    if (view === "end") {
      return CONFIG.routes.end;
    }

    return getPoemHash(state.currentIndex);
  }

  function parseHash(hash) {
    const normalizedHash = isNonEmptyString(hash) ? hash.trim() : "";

    if (!normalizedHash || normalizedHash === CONFIG.routes.cover) {
      return { type: "cover", hash: CONFIG.routes.cover };
    }

    if (normalizedHash === CONFIG.routes.end) {
      return { type: "end", hash: CONFIG.routes.end };
    }

    const match = normalizedHash.match(/^#poem-(\d{2})$/i);
    if (!match) {
      return { type: "invalid", hash: normalizedHash };
    }

    const index = Number(match[1]) - 1;
    if (!Number.isInteger(index)) {
      return { type: "invalid", hash: normalizedHash };
    }

    return {
      type: "poem",
      hash: getPoemHash(index),
      index
    };
  }

  function updateHistoryHash(hash) {
    if (!isNonEmptyString(hash) || state.currentHash === hash) {
      return;
    }

    try {
      window.history.replaceState(null, "", hash);
      state.currentHash = hash;
    } catch (error) {
      window.location.hash = hash;
      state.currentHash = hash;
    }
  }

  function isFocusableElement(element) {
    return (
      element &&
      typeof element.focus === "function" &&
      !element.hasAttribute("disabled") &&
      element.getAttribute("aria-hidden") !== "true"
    );
  }

  function isInteractiveTarget(target) {
    return !!(target instanceof Element && target.closest("button, a, summary"));
  }

  function isFormTarget(target) {
    return !!(
      target instanceof Element &&
      target.closest("input, textarea, select, button, summary, [contenteditable='true']")
    );
  }

  function setLiveText(node, message) {
    if (!node) {
      return;
    }

    node.textContent = "";
    window.setTimeout(function () {
      node.textContent = message;
    }, 20);
  }

  function showToast(message) {
    if (!refs.toast) {
      return;
    }

    clearTimeout(state.toastTimer);
    refs.toast.textContent = message;
    refs.toast.classList.add("is-visible");
    state.toastTimer = window.setTimeout(function () {
      refs.toast.classList.remove("is-visible");
    }, CONFIG.toastDuration);
  }

  function writeClipboardText(value) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value);
    }

    return new Promise(function (resolve, reject) {
      const helper = document.createElement("textarea");
      helper.value = value;
      helper.setAttribute("readonly", "");
      helper.style.position = "absolute";
      helper.style.left = "-9999px";
      document.body.appendChild(helper);
      helper.select();

      const didCopy = document.execCommand("copy");
      document.body.removeChild(helper);

      if (didCopy) {
        resolve();
      } else {
        reject(new Error("Copy command failed."));
      }
    });
  }

  function getSelectedTextWithin(container) {
    if (!(container instanceof Element)) {
      return "";
    }

    const selection = window.getSelection && window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      return "";
    }

    const text = selection.toString().trim();
    if (!text) {
      return "";
    }

    const range = selection.getRangeAt(0);
    const ancestor =
      range.commonAncestorContainer.nodeType === 1
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;

    if (!ancestor || !container.contains(ancestor)) {
      return "";
    }

    return text;
  }

  function clearStoredSelection() {
    state.selectedQuoteText = "";
    state.selectedQuoteIndex = null;
  }

  function getFocusableOverviewElements() {
    return Array.from(
      refs.overviewDrawer.querySelectorAll(
        "button, [href], summary, [tabindex]:not([tabindex='-1'])"
      )
    ).filter(isFocusableElement);
  }

  // Data validation

  function fallbackPalette() {
    return {
      accent: "#8EA0B7",
      accentSoft: "#D6C0A1",
      glow: "rgba(142, 160, 183, 0.22)",
      glowSoft: "rgba(214, 192, 161, 0.18)"
    };
  }

  function normalizePalette(palette) {
    const fallback = fallbackPalette();
    const normalized = palette && typeof palette === "object" ? palette : {};

    return {
      accent: normalizeString(normalized.accent, fallback.accent),
      accentSoft: normalizeString(normalized.accentSoft, fallback.accentSoft),
      glow: normalizeString(normalized.glow, fallback.glow),
      glowSoft: normalizeString(normalized.glowSoft, fallback.glowSoft)
    };
  }

  function normalizePoemEntry(entry, index) {
    const issues = [];

    if (!entry || typeof entry !== "object") {
      issues.push("Entry " + (index + 1) + " is not an object.");
      return { poem: null, issues: issues };
    }

    const poemLines = Array.isArray(entry.poem)
      ? entry.poem.filter(isNonEmptyString).map(function (line) {
          return line.trim();
        })
      : [];

    if (!poemLines.length) {
      issues.push(
        "Entry " + (index + 1) + " was skipped because it has no valid poem lines."
      );
      return { poem: null, issues: issues };
    }

    if (!isNonEmptyString(entry.title)) {
      issues.push("Entry " + (index + 1) + " is missing a title.");
    }

    if (!isNonEmptyString(entry.scene)) {
      issues.push("Entry " + (index + 1) + " is missing a route name.");
    }

    const quoteIndex = Number.isInteger(entry.quoteIndex)
      ? clamp(entry.quoteIndex, 0, poemLines.length - 1)
      : 0;

    return {
      poem: {
        id: Number.isFinite(entry.id) ? entry.id : index + 1,
        title: normalizeString(entry.title, "Untitled Road"),
        scene: normalizeString(entry.scene, CONFIG.defaultScene),
        duration: normalizeString(entry.duration, CONFIG.defaultDuration),
        mood: normalizeString(entry.mood, CONFIG.defaultMood),
        ambient: normalizeString(entry.ambient, CONFIG.defaultAmbient),
        note: normalizeString(entry.note, CONFIG.defaultNote),
        quoteIndex: quoteIndex,
        palette: normalizePalette(entry.palette),
        image: normalizeString(
          entry.image,
          "assets/images/scene-" + formatIndex(index + 1) + ".svg"
        ),
        poem: poemLines,
        imagePrompt: normalizeString(entry.imagePrompt, CONFIG.defaultImagePrompt)
      },
      issues: issues
    };
  }

  function normalizePoems(input) {
    const result = {
      poems: [],
      issues: []
    };

    if (!Array.isArray(input)) {
      result.issues.push("Poem data is not an array.");
      return result;
    }

    input.forEach(function (entry, index) {
      const normalized = normalizePoemEntry(entry, index);
      if (normalized.poem) {
        result.poems.push(normalized.poem);
      }

      if (normalized.issues.length) {
        result.issues = result.issues.concat(normalized.issues);
      }
    });

    return result;
  }

  // Render functions

  function renderPoemLines(entry) {
    return entry.poem
      .map(function (line, lineIndex) {
        const featuredClass =
          lineIndex === entry.quoteIndex ? " poem-line--featured" : "";

        return (
          '<span class="poem-line' +
          featuredClass +
          '">' +
          escapeHtml(line) +
          "</span>"
        );
      })
      .join("");
  }

  function renderPage(entry, index, total) {
    const pageHash = getPoemHash(index).slice(1);

    return (
      '<article class="book-page" id="' +
      pageHash +
      '" data-index="' +
      index +
      '" data-id="' +
      entry.id +
      '" aria-label="Poem ' +
      (index + 1) +
      " of " +
      total +
      ": " +
      escapeHtml(entry.title) +
      '">' +
      '<div class="page-card">' +
      '<figure class="page-visual">' +
      '<img src="' +
      escapeHtml(entry.image) +
      '" alt="' +
      escapeHtml(entry.scene) +
      ' scene for "' +
      escapeHtml(entry.title) +
      '" width="' +
      CONFIG.defaultImageWidth +
      '" height="' +
      CONFIG.defaultImageHeight +
      '" loading="' +
      (index === 0 ? "eager" : "lazy") +
      '" fetchpriority="' +
      (index === 0 ? "high" : "low") +
      '" decoding="async" />' +
      '<figcaption class="visual-caption">' +
      '<span class="visual-pill">' +
      escapeHtml(entry.scene) +
      "</span>" +
      '<span class="visual-pill">' +
      escapeHtml(entry.ambient) +
      "</span>" +
      "</figcaption>" +
      "</figure>" +
      '<div class="page-paper">' +
      '<div class="page-topline">' +
      '<p class="page-number">' +
      formatIndex(index + 1) +
      " / " +
      formatIndex(total) +
      "</p>" +
      '<p class="page-ambient">' +
      escapeHtml(entry.mood) +
      "</p>" +
      "</div>" +
      "<div>" +
      "<h3>" +
      escapeHtml(entry.title) +
      "</h3>" +
      '<div class="page-meta">' +
      '<span class="scene-chip">' +
      escapeHtml(entry.scene) +
      "</span>" +
      '<p class="page-duration">' +
      escapeHtml(entry.duration) +
      "</p>" +
      "</div>" +
      "</div>" +
      '<p class="page-note">' +
      escapeHtml(entry.note) +
      "</p>" +
      '<div class="poem" data-poem-index="' +
      index +
      '" aria-label="Poem text for ' +
      escapeHtml(entry.title) +
      '">' +
      "<p>" +
      renderPoemLines(entry) +
      "</p>" +
      "</div>" +
      '<div class="page-actions" aria-label="Poem controls">' +
      '<div class="page-actions__group">' +
      '<button class="audio-button" type="button" data-action="read" data-index="' +
      index +
      '" aria-label="Read ' +
      escapeHtml(entry.title) +
      ' aloud">' +
      '<span class="wave" aria-hidden="true"><span></span><span></span><span></span></span>' +
      "<span>Read Aloud</span>" +
      "</button>" +
      '<button class="audio-button" type="button" data-action="pause" data-index="' +
      index +
      '" aria-label="Pause or resume ' +
      escapeHtml(entry.title) +
      '">' +
      "Pause" +
      "</button>" +
      '<button class="audio-button" type="button" data-action="stop" data-index="' +
      index +
      '" aria-label="Stop reading ' +
      escapeHtml(entry.title) +
      '">' +
      "Stop" +
      "</button>" +
      "</div>" +
      '<div class="page-actions__group">' +
      '<button class="audio-button" type="button" data-action="copy" data-index="' +
      index +
      '" aria-label="Copy a quote from ' +
      escapeHtml(entry.title) +
      '">' +
      "Copy Quote" +
      "</button>" +
      '<p class="page-copy-note">Select a line to copy it, or copy the featured line.</p>' +
      "</div>" +
      "</div>" +
      '<details class="creative-notes">' +
      "<summary>Creative notes</summary>" +
      "<p>" +
      escapeHtml(entry.imagePrompt) +
      "</p>" +
      "</details>" +
      "</div>" +
      "</div>" +
      "</article>"
    );
  }

  function renderOverviewItem(entry, index) {
    return (
      '<div class="overview-item" data-overview-index="' +
      index +
      '">' +
      '<p class="overview-item__index">' +
      formatIndex(index + 1) +
      "</p>" +
      '<div class="overview-item__meta">' +
      '<p class="overview-item__title">' +
      escapeHtml(entry.title) +
      "</p>" +
      '<p class="overview-item__route">' +
      escapeHtml(entry.scene) +
      "</p>" +
      "</div>" +
      '<button class="overview-item__button" type="button" data-jump-index="' +
      index +
      '" aria-label="Open ' +
      escapeHtml(entry.title) +
      '">' +
      "Open" +
      "</button>" +
      "</div>"
    );
  }

  function renderBook() {
    refs.bookTrack.innerHTML = state.poems
      .map(function (entry, index) {
        return renderPage(entry, index, state.poems.length);
      })
      .join("");

    refs.overviewList.innerHTML = state.poems
      .map(function (entry, index) {
        return renderOverviewItem(entry, index);
      })
      .join("");

    state.pageNodes = Array.from(refs.bookTrack.querySelectorAll(".book-page"));
    state.imageNodes = state.pageNodes.map(function (page) {
      return page.querySelector("img");
    });
    state.overviewNodes = Array.from(
      refs.overviewList.querySelectorAll(".overview-item")
    );

    refs.pageTotal.textContent = formatIndex(state.poems.length);
  }

  function renderFallback() {
    refs.bookTrack.innerHTML =
      '<article class="book-page is-current" aria-label="Book unavailable">' +
      '<div class="page-card">' +
      '<div class="page-paper">' +
      "<h3>Book unavailable</h3>" +
      '<p class="page-note">The poem data could not be loaded in this browser.</p>' +
      "</div>" +
      "</div>" +
      "</article>";

    refs.overviewList.innerHTML = "";
    refs.pageCurrent.textContent = "00";
    refs.pageTotal.textContent = "00";
    refs.chromeIndex.textContent = "00 / 00";
    refs.chromeTitle.textContent = "No poems available";
    refs.currentScene.textContent = "Unavailable";
    refs.currentDuration.textContent = "Please check the local poem data.";
    refs.speechStatus.textContent = "Poem data could not be loaded.";
  }

  // UI updates

  function applyPalette(entry) {
    const palette = entry && entry.palette ? entry.palette : fallbackPalette();

    document.documentElement.style.setProperty(
      "--color-accent",
      palette.accent
    );
    document.documentElement.style.setProperty(
      "--color-accent-soft",
      palette.accentSoft
    );
    document.documentElement.style.setProperty(
      "--color-accent-glow",
      palette.glow
    );
    document.documentElement.style.setProperty(
      "--color-accent-glow-soft",
      palette.glowSoft
    );
  }

  function updateThemeControls() {
    const nextTheme = state.currentTheme === "light" ? "dusk" : "light";
    const nextThemeLabel =
      nextTheme.charAt(0).toUpperCase() + nextTheme.slice(1) + " Mode";

    refs.themeToggle.textContent = "Switch to " + nextThemeLabel;
    refs.chromeThemeToggle.textContent = nextThemeLabel;
    refs.themeToggle.setAttribute(
      "aria-label",
      "Switch to " + nextThemeLabel
    );
    refs.chromeThemeToggle.setAttribute(
      "aria-label",
      "Switch to " + nextThemeLabel
    );
    refs.themeToggle.setAttribute(
      "aria-pressed",
      String(state.currentTheme === "light")
    );
    refs.chromeThemeToggle.setAttribute(
      "aria-pressed",
      String(state.currentTheme === "light")
    );
  }

  function setTheme(theme, options) {
    const nextTheme =
      theme === "light" || theme === "dusk" ? theme : CONFIG.defaultTheme;
    const shouldPersist = !options || options.persist !== false;

    state.currentTheme = nextTheme;
    refs.body.dataset.theme = nextTheme;
    updateThemeControls();

    if (shouldPersist) {
      storageSet(CONFIG.storageKeys.theme, nextTheme);
    }
  }

  function updatePageClasses() {
    state.pageNodes.forEach(function (page, index) {
      const isCurrent = index === state.currentIndex;
      const isNeighbor = Math.abs(index - state.currentIndex) === 1;

      page.classList.toggle("is-current", isCurrent);
      page.classList.toggle("is-neighbor", isNeighbor);
      page.setAttribute("aria-current", isCurrent ? "page" : "false");
    });
  }

  function updateOverviewState() {
    state.overviewNodes.forEach(function (item, index) {
      const isCurrent = index === state.currentIndex;
      const jumpButton = item.querySelector("[data-jump-index]");

      item.classList.toggle("is-current", isCurrent);
      if (jumpButton) {
        jumpButton.setAttribute("aria-current", isCurrent ? "page" : "false");
      }
    });
  }

  function updateNavigationUI() {
    const poem = state.poems[state.currentIndex];
    if (!poem) {
      return;
    }

    const currentDisplay = formatIndex(state.currentIndex + 1);
    const totalDisplay = formatIndex(state.poems.length);

    refs.pageCurrent.textContent = currentDisplay;
    refs.chromeIndex.textContent = currentDisplay + " / " + totalDisplay;
    refs.chromeTitle.textContent = poem.title;
    refs.currentScene.textContent = poem.scene;
    refs.currentDuration.textContent = poem.duration;
    refs.progressLine.style.width =
      ((state.currentIndex + 1) / state.poems.length) * 100 + "%";
    refs.prevPage.disabled = state.currentIndex === 0;
    refs.nextPage.disabled = state.currentIndex === state.poems.length - 1;
  }

  function updateImagePriorities() {
    state.imageNodes.forEach(function (image, index) {
      if (!image) {
        return;
      }

      const distance = Math.abs(index - state.currentIndex);
      const isNearby = distance <= CONFIG.neighborImageRange;

      image.loading = isNearby ? "eager" : "lazy";
      image.fetchPriority = distance === 0 ? "high" : isNearby ? "auto" : "low";
      image.decoding = distance === 0 ? "sync" : "async";
    });
  }

  function updateSpeechButtons() {
    state.pageNodes.forEach(function (page, index) {
      const poem = state.poems[index];
      const readButton = page.querySelector('[data-action="read"]');
      const pauseButton = page.querySelector('[data-action="pause"]');
      const stopButton = page.querySelector('[data-action="stop"]');
      const isCurrentPage = index === state.currentIndex;
      const isActive = poem && state.activePoemId === poem.id;

      page.classList.toggle("is-speaking", isActive && !state.isPaused);
      page.classList.toggle("is-paused", isActive && state.isPaused);

      if (!readButton || !pauseButton || !stopButton) {
        return;
      }

      if (!state.speechSupported) {
        readButton.disabled = true;
        pauseButton.disabled = true;
        stopButton.disabled = true;
        pauseButton.textContent = "Pause";
        readButton.setAttribute("aria-pressed", "false");
        pauseButton.setAttribute("aria-pressed", "false");
        return;
      }

      readButton.disabled = !isCurrentPage;
      pauseButton.disabled = !isActive;
      stopButton.disabled = !isActive;
      readButton.classList.toggle("is-active", isActive && !state.isPaused);
      pauseButton.classList.toggle("is-active", isActive && state.isPaused);
      stopButton.classList.remove("is-active");
      readButton.setAttribute(
        "aria-pressed",
        String(isActive && !state.isPaused)
      );
      pauseButton.setAttribute("aria-pressed", String(isActive && state.isPaused));
      pauseButton.textContent = isActive && state.isPaused ? "Resume" : "Pause";
    });
  }

  function updateRoutePersistence(hash) {
    if (isNonEmptyString(hash)) {
      storageSet(CONFIG.storageKeys.route, hash);
    }
  }

  function setCurrentView(view, options) {
    const nextView =
      view === "cover" || view === "poem" || view === "end" ? view : "poem";
    const shouldUpdateHash = !options || options.updateHash !== false;
    const nextHash =
      options && options.hash ? options.hash : getViewHash(nextView);

    state.currentView = nextView;

    if (shouldUpdateHash) {
      updateHistoryHash(nextHash);
      updateRoutePersistence(nextHash);
    }
  }

  function setCurrentIndex(index, options) {
    const poemCount = state.poems.length;
    if (!poemCount) {
      return;
    }

    const nextIndex = clamp(index, 0, poemCount - 1);
    const hasChanged = nextIndex !== state.currentIndex;
    const shouldAnnounce = !options || options.announce !== false;
    const shouldPreserveSpeech = options && options.preserveSpeech;
    const shouldUpdateHash = !options || options.updateHash !== false;

    state.currentIndex = nextIndex;
    updatePageClasses();
    updateOverviewState();
    updateNavigationUI();
    applyPalette(state.poems[nextIndex]);
    updateImagePriorities();

    if (hasChanged && !shouldPreserveSpeech) {
      stopSpeech(false);
    }

    if (hasChanged) {
      clearStoredSelection();
    }

    updateSpeechButtons();

    if (shouldUpdateHash && state.currentView === "poem") {
      setCurrentView("poem", {
        updateHash: true,
        hash: getPoemHash(nextIndex)
      });
    }

    if (hasChanged && shouldAnnounce) {
      setLiveText(
        refs.pageStatus,
        formatIndex(nextIndex + 1) +
          " of " +
          formatIndex(poemCount) +
          ". " +
          state.poems[nextIndex].title +
          ". " +
          state.poems[nextIndex].scene +
          "."
      );
    }
  }

  // Navigation actions

  function scrollTrackToIndex(index, behavior) {
    const page = state.pageNodes[index];
    if (!page) {
      return;
    }

    const left =
      page.offsetLeft - (refs.bookTrack.clientWidth - page.clientWidth) / 2;

    refs.bookTrack.scrollTo({
      left: left,
      behavior: resolveBehavior(behavior)
    });
  }

  function alignBookSection(behavior) {
    refs.bookSection.scrollIntoView({
      behavior: resolveBehavior(behavior),
      block: "start"
    });
  }

  function goToPoem(index, options) {
    const settings = options || {};
    const nextIndex = clamp(index, 0, state.poems.length - 1);

    if (settings.alignSection !== false) {
      alignBookSection(settings.behavior);
    }

    scrollTrackToIndex(nextIndex, settings.behavior);
    setCurrentView("poem", {
      updateHash: false
    });
    setCurrentIndex(nextIndex, {
      announce: settings.announce !== false,
      preserveSpeech: settings.preserveSpeech,
      updateHash: true
    });

    if (settings.focusTrack) {
      refs.bookTrack.focus({ preventScroll: true });
    }
  }

  function goToCover(options) {
    const settings = options || {};

    stopSpeech(false);
    refs.hero.scrollIntoView({
      behavior: resolveBehavior(settings.behavior),
      block: "start"
    });
    setCurrentView("cover", {
      updateHash: true,
      hash: CONFIG.routes.cover
    });
  }

  function goToEnd(options) {
    const settings = options || {};

    stopSpeech(false);
    refs.closing.scrollIntoView({
      behavior: resolveBehavior(settings.behavior),
      block: "start"
    });
    setCurrentView("end", {
      updateHash: true,
      hash: CONFIG.routes.end
    });
  }

  function syncTrackState() {
    if (!state.pageNodes.length) {
      return;
    }

    const trackCenter = refs.bookTrack.scrollLeft + refs.bookTrack.clientWidth / 2;
    let closestIndex = state.currentIndex;
    let closestDistance = Number.POSITIVE_INFINITY;

    state.pageNodes.forEach(function (page, index) {
      const pageCenter = page.offsetLeft + page.clientWidth / 2;
      const distance = Math.abs(pageCenter - trackCenter);
      const normalizedOffset = (pageCenter - trackCenter) / page.clientWidth;

      page.style.setProperty(
        "--page-offset",
        Math.max(-1, Math.min(1, normalizedOffset)).toFixed(3)
      );

      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });

    if (closestIndex !== state.currentIndex) {
      setCurrentView("poem", {
        updateHash: false
      });
      setCurrentIndex(closestIndex, {
        announce: true,
        updateHash: true
      });
    }
  }

  function syncViewFromScroll() {
    const viewportCenter = window.scrollY + window.innerHeight * 0.45;
    const bookStart = refs.bookSection.offsetTop - window.innerHeight * 0.12;
    const endStart = refs.closing.offsetTop - window.innerHeight * 0.28;

    if (viewportCenter < bookStart) {
      if (state.currentView !== "cover") {
        stopSpeech(false);
        setCurrentView("cover", {
          updateHash: true,
          hash: CONFIG.routes.cover
        });
      }
      return;
    }

    if (viewportCenter >= endStart) {
      if (state.currentView !== "end") {
        stopSpeech(false);
        setCurrentView("end", {
          updateHash: true,
          hash: CONFIG.routes.end
        });
      }
      return;
    }

    if (state.currentView !== "poem") {
      setCurrentView("poem", {
        updateHash: true,
        hash: getPoemHash(state.currentIndex)
      });
    }
  }

  function routeToHash(hash, options) {
    const route = parseHash(hash);
    const settings = options || {};

    if (route.type === "poem" && route.index < state.poems.length) {
      goToPoem(route.index, {
        behavior: settings.behavior || "auto",
        alignSection: settings.alignSection !== false,
        focusTrack: settings.focusTrack === true,
        announce: settings.announce === true
      });
      return;
    }

    if (route.type === "end") {
      goToEnd({
        behavior: settings.behavior || "auto"
      });
      return;
    }

    goToCover({
      behavior: settings.behavior || "auto"
    });
  }

  function getInitialRoute() {
    const currentHash = parseHash(window.location.hash);
    if (currentHash.type !== "invalid") {
      return currentHash.hash;
    }

    const storedRoute = storageGet(CONFIG.storageKeys.route);
    const storedHash = parseHash(storedRoute);
    if (storedHash.type !== "invalid") {
      return storedHash.hash;
    }

    return CONFIG.routes.cover;
  }

  function openOverview() {
    if (state.overviewOpen) {
      return;
    }

    state.overviewOpen = true;
    state.lastFocusedElement = document.activeElement;
    refs.body.classList.add("is-overview-open");
    refs.overviewDrawer.setAttribute("aria-hidden", "false");
    refs.openOverview.setAttribute("aria-expanded", "true");
    refs.closeOverview.focus();
  }

  function closeOverview() {
    if (!state.overviewOpen) {
      return;
    }

    state.overviewOpen = false;
    refs.body.classList.remove("is-overview-open");
    refs.overviewDrawer.setAttribute("aria-hidden", "true");
    refs.openOverview.setAttribute("aria-expanded", "false");

    if (isFocusableElement(state.lastFocusedElement)) {
      state.lastFocusedElement.focus();
    }
  }

  function trapOverviewFocus(event) {
    if (!state.overviewOpen || event.key !== "Tab") {
      return;
    }

    const focusable = getFocusableOverviewElements();
    if (!focusable.length) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function handlePointerDrag() {
    let pointerId = null;
    let startX = 0;
    let startScrollLeft = 0;

    refs.bookTrack.addEventListener("pointerdown", function (event) {
      if (event.button !== 0 || isInteractiveTarget(event.target)) {
        return;
      }

      state.isDragging = true;
      state.suppressClick = false;
      pointerId = event.pointerId;
      startX = event.clientX;
      startScrollLeft = refs.bookTrack.scrollLeft;
      refs.bookTrack.classList.add("is-dragging");
      refs.bookTrack.setPointerCapture(pointerId);
    });

    refs.bookTrack.addEventListener("pointermove", function (event) {
      if (!state.isDragging) {
        return;
      }

      const distance = event.clientX - startX;
      if (Math.abs(distance) > CONFIG.pointerThreshold) {
        state.suppressClick = true;
      }

      refs.bookTrack.scrollLeft = startScrollLeft - distance * 1.08;
    });

    function endDrag() {
      if (!state.isDragging) {
        return;
      }

      state.isDragging = false;
      refs.bookTrack.classList.remove("is-dragging");

      if (pointerId !== null) {
        try {
          refs.bookTrack.releasePointerCapture(pointerId);
        } catch (error) {
          // Ignore release failures from non-captured pointers.
        }
      }

      pointerId = null;
      window.setTimeout(function () {
        state.suppressClick = false;
      }, 20);
    }

    refs.bookTrack.addEventListener("pointerup", endDrag);
    refs.bookTrack.addEventListener("pointercancel", endDrag);
    refs.bookTrack.addEventListener(
      "click",
      function (event) {
        if (!state.suppressClick) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
      },
      true
    );
  }

  // Speech actions

  function setSpeechStatus(message) {
    refs.speechStatus.textContent = message;
  }

  function getVoices() {
    return window.speechSynthesis
      .getVoices()
      .filter(function (voice) {
        return voice.lang && voice.lang.toLowerCase().indexOf("en") === 0;
      });
  }

  function pickVoice() {
    const voices = getVoices();
    state.voice =
      voices.find(function (voice) {
        return /samantha|allison|daniel|karen/i.test(voice.name);
      }) ||
      voices[0] ||
      null;
  }

  function stopSpeech(announceStop) {
    if (!state.speechSupported) {
      return;
    }

    window.speechSynthesis.cancel();
    state.activeUtterance = null;
    state.activePoemId = null;
    state.isPaused = false;
    updateSpeechButtons();
    setSpeechStatus(announceStop ? "Reading stopped." : "");
  }

  function readPoem(index) {
    if (!state.speechSupported) {
      setSpeechStatus("Read aloud is not supported in this browser.");
      return;
    }

    if (index !== state.currentIndex) {
      setSpeechStatus("Read aloud is available for the current page only.");
      return;
    }

    const poem = state.poems[index];
    if (!poem) {
      return;
    }

    if (state.activePoemId === poem.id && state.isPaused) {
      window.speechSynthesis.resume();
      state.isPaused = false;
      updateSpeechButtons();
      setSpeechStatus('Reading "' + poem.title + '" aloud.');
      return;
    }

    stopSpeech(false);

    const utterance = new SpeechSynthesisUtterance(
      poem.title + ". " + poem.poem.join(" ")
    );

    utterance.lang = CONFIG.speech.lang;
    utterance.rate = CONFIG.speech.rate;
    utterance.pitch = CONFIG.speech.pitch;
    utterance.volume = CONFIG.speech.volume;

    if (state.voice) {
      utterance.voice = state.voice;
    }

    utterance.onstart = function () {
      state.activePoemId = poem.id;
      state.activeUtterance = utterance;
      state.isPaused = false;
      updateSpeechButtons();
      setSpeechStatus('Reading "' + poem.title + '" aloud.');
    };

    utterance.onend = function () {
      state.activeUtterance = null;
      state.activePoemId = null;
      state.isPaused = false;
      updateSpeechButtons();
      setSpeechStatus('Finished "' + poem.title + '".');
    };

    utterance.onerror = function () {
      state.activeUtterance = null;
      state.activePoemId = null;
      state.isPaused = false;
      updateSpeechButtons();
      setSpeechStatus("Reading aloud was interrupted.");
    };

    window.speechSynthesis.speak(utterance);
  }

  function pauseOrResumeSpeech(index) {
    if (!state.speechSupported) {
      return;
    }

    const poem = state.poems[index];
    if (!poem || state.activePoemId !== poem.id) {
      return;
    }

    if (state.isPaused) {
      window.speechSynthesis.resume();
      state.isPaused = false;
      setSpeechStatus('Reading "' + poem.title + '" aloud.');
    } else {
      window.speechSynthesis.pause();
      state.isPaused = true;
      setSpeechStatus('Paused "' + poem.title + '".');
    }

    updateSpeechButtons();
  }

  // Quote and share actions

  function copyQuote(index) {
    const poem = state.poems[index];
    const page = state.pageNodes[index];
    const poemContainer =
      page && page.querySelector('[data-poem-index="' + index + '"]');

    if (!poem) {
      return;
    }

    const selection =
      getSelectedTextWithin(poemContainer) ||
      (state.selectedQuoteIndex === index ? state.selectedQuoteText : "");
    const fallbackQuote = poem.poem[poem.quoteIndex] || poem.poem[0];
    const quoteText = selection || fallbackQuote;
    const composedQuote = '"' + quoteText + '" - ' + poem.title;

    writeClipboardText(composedQuote)
      .then(function () {
        if (window.getSelection) {
          window.getSelection().removeAllRanges();
        }

        showToast("Quote copied.");
        setLiveText(
          refs.pageStatus,
          selection ? "Selected quote copied." : "Featured quote copied."
        );
      })
      .catch(function () {
        showToast("Could not copy the quote.");
        setLiveText(refs.pageStatus, "Could not copy the quote.");
      });
  }

  function shareCurrentView() {
    const shareData = {
      title: "5-Hour Poetry Book",
      text: "A poetic digital book of short road-trip poems for weekend escapes.",
      url: window.location.href
    };

    if (navigator.share) {
      navigator
        .share(shareData)
        .then(function () {
          showToast("Shared.");
        })
        .catch(function () {
          showToast("Share was cancelled.");
        });
      return;
    }

    writeClipboardText(window.location.href)
      .then(function () {
        showToast("Link copied.");
      })
      .catch(function () {
        showToast("Could not copy the link.");
      });
  }

  // Event handlers

  function handleBookActionClick(event) {
    const button = event.target.closest("[data-action]");
    if (!button) {
      return;
    }

    const index = Number(button.getAttribute("data-index"));
    const action = button.getAttribute("data-action");

    if (action === "read") {
      readPoem(index);
    } else if (action === "pause") {
      pauseOrResumeSpeech(index);
    } else if (action === "stop") {
      stopSpeech(true);
    } else if (action === "copy") {
      copyQuote(index);
    }
  }

  function handleOverviewClick(event) {
    const jumpButton = event.target.closest("[data-jump-index]");
    if (!jumpButton) {
      return;
    }

    const index = Number(jumpButton.getAttribute("data-jump-index"));
    closeOverview();
    goToPoem(index, {
      behavior: "smooth",
      focusTrack: true,
      announce: true
    });
  }

  function handleGlobalKeydown(event) {
    if (state.overviewOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeOverview();
      } else {
        trapOverviewFocus(event);
      }
      return;
    }

    if (isFormTarget(event.target)) {
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      goToPoem(Math.min(state.currentIndex + 1, state.poems.length - 1), {
        focusTrack: true
      });
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goToPoem(Math.max(state.currentIndex - 1, 0), {
        focusTrack: true
      });
    }
  }

  function handleTrackKeydown(event) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goToPoem(Math.min(state.currentIndex + 1, state.poems.length - 1), {
        focusTrack: true
      });
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goToPoem(Math.max(state.currentIndex - 1, 0), {
        focusTrack: true
      });
    }
  }

  function handleScrollSync() {
    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
    }

    state.rafId = window.requestAnimationFrame(function () {
      syncTrackState();
      syncViewFromScroll();
    });
  }

  function handleHashChange() {
    routeToHash(window.location.hash, {
      behavior: "auto",
      focusTrack: false,
      announce: false
    });
  }

  function handleSelectionChange() {
    const currentPage = state.pageNodes[state.currentIndex];
    const poemContainer =
      currentPage &&
      currentPage.querySelector('[data-poem-index="' + state.currentIndex + '"]');
    const selectedText = getSelectedTextWithin(poemContainer);

    if (selectedText) {
      state.selectedQuoteText = selectedText;
      state.selectedQuoteIndex = state.currentIndex;
      return;
    }

    clearStoredSelection();
  }

  function bindEvents() {
    refs.bookTrack.addEventListener("click", handleBookActionClick);
    refs.bookTrack.addEventListener("keydown", handleTrackKeydown);
    refs.bookTrack.addEventListener("scroll", handleScrollSync);
    refs.overviewList.addEventListener("click", handleOverviewClick);
    refs.themeToggle.addEventListener("click", function () {
      setTheme(state.currentTheme === "light" ? "dusk" : "light");
    });
    refs.chromeThemeToggle.addEventListener("click", function () {
      setTheme(state.currentTheme === "light" ? "dusk" : "light");
    });
    refs.openBook.addEventListener("click", function () {
      goToPoem(0, {
        behavior: "smooth",
        focusTrack: true
      });
    });
    refs.prevPage.addEventListener("click", function () {
      goToPoem(Math.max(state.currentIndex - 1, 0), {
        focusTrack: true
      });
    });
    refs.nextPage.addEventListener("click", function () {
      goToPoem(Math.min(state.currentIndex + 1, state.poems.length - 1), {
        focusTrack: true
      });
    });
    refs.shufflePage.addEventListener("click", function () {
      if (state.poems.length < 2) {
        return;
      }

      let nextIndex = state.currentIndex;
      while (nextIndex === state.currentIndex) {
        nextIndex = Math.floor(Math.random() * state.poems.length);
      }

      goToPoem(nextIndex, {
        focusTrack: true
      });
      showToast("Jumped to " + state.poems[nextIndex].title + ".");
    });
    refs.startAgain.addEventListener("click", function () {
      closeOverview();
      stopSpeech(false);
      goToPoem(0, {
        behavior: "smooth",
        focusTrack: true
      });
    });
    refs.shareBook.addEventListener("click", shareCurrentView);
    refs.openOverview.addEventListener("click", openOverview);
    refs.closeOverview.addEventListener("click", closeOverview);
    refs.overviewDrawer.addEventListener("click", function (event) {
      if (event.target.hasAttribute("data-close-overview")) {
        closeOverview();
      }
    });
    window.addEventListener("keydown", handleGlobalKeydown);
    window.addEventListener("scroll", handleScrollSync, { passive: true });
    window.addEventListener("resize", function () {
      window.requestAnimationFrame(function () {
        scrollTrackToIndex(state.currentIndex, "auto");
        syncTrackState();
        syncViewFromScroll();
      });
    });
    window.addEventListener("hashchange", handleHashChange);
    document.addEventListener("selectionchange", handleSelectionChange);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        stopSpeech(false);
        closeOverview();
      }
    });

    if (window.matchMedia) {
      const motionQuery = window.matchMedia(CONFIG.motionQuery);
      if (motionQuery.addEventListener) {
        motionQuery.addEventListener("change", function (event) {
          state.reduceMotion = event.matches;
        });
      }
    }

    handlePointerDrag();
  }

  // Init

  const normalized = normalizePoems(window.POEMS);
  state.poems = normalized.poems;
  state.invalidEntries = normalized.issues;

  const storedTheme = storageGet(CONFIG.storageKeys.theme);
  setTheme(
    storedTheme === "light" || storedTheme === "dusk"
      ? storedTheme
      : CONFIG.defaultTheme,
    { persist: false }
  );

  if (!state.poems.length) {
    renderFallback();
    bindEvents();
    return;
  }

  renderBook();

  if (state.speechSupported) {
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
    setSpeechStatus(
      state.invalidEntries.length
        ? "Some malformed poem entries were skipped during loading."
        : "Read aloud is ready."
    );
  } else if (state.invalidEntries.length) {
    setSpeechStatus("Some malformed poem entries were skipped during loading.");
  } else {
    setSpeechStatus("Read aloud is not supported in this browser.");
  }

  bindEvents();
  setCurrentIndex(0, {
    announce: false,
    preserveSpeech: true,
    updateHash: false
  });
  syncTrackState();

  routeToHash(getInitialRoute(), {
    behavior: "auto",
    focusTrack: false,
    announce: false
  });
})();
