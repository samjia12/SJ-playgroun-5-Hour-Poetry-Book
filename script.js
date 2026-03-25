(function () {
  const poems = Array.isArray(window.POEMS) ? window.POEMS : [];

  const state = {
    currentIndex: 0,
    isDragging: false,
    suppressClick: false,
    speechSupported:
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      "SpeechSynthesisUtterance" in window,
    activePoemId: null,
    activeUtterance: null,
    isPaused: false,
    voice: null,
    toastTimer: null,
    observer: null,
    reduceMotion:
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  };

  const bookTrack = document.getElementById("book-track");
  const pageCurrent = document.getElementById("page-current");
  const pageTotal = document.getElementById("page-total");
  const currentScene = document.getElementById("current-scene");
  const currentDuration = document.getElementById("current-duration");
  const progressLine = document.getElementById("progress-line");
  const speechStatus = document.getElementById("speech-status");
  const themeToggle = document.getElementById("theme-toggle");
  const openBookButton = document.getElementById("open-book");
  const prevPageButton = document.getElementById("prev-page");
  const nextPageButton = document.getElementById("next-page");
  const shufflePageButton = document.getElementById("shuffle-page");
  const startAgainButton = document.getElementById("start-again");
  const shareBookButton = document.getElementById("share-book");
  const toast = document.getElementById("toast");

  if (!poems.length || !bookTrack) {
    return;
  }

  const formatIndex = (value) => String(value).padStart(2, "0");

  const renderPoemLines = (poem, quoteIndex) =>
    poem
      .map(
        (line, index) => `
          <span class="poem-line ${index === quoteIndex ? "poem-line--featured" : ""}">
            ${line}
          </span>
        `
      )
      .join("");

  const renderPage = (entry, index) => `
    <article
      class="book-page"
      data-index="${index}"
      data-id="${entry.id}"
      aria-label="Poem ${index + 1} of ${poems.length}: ${entry.title}"
    >
      <div class="page-card">
        <figure class="page-visual">
          <img
            src="${entry.image}"
            alt="${entry.scene} scene for '${entry.title}'"
            loading="${index < 3 ? "eager" : "lazy"}"
            decoding="async"
          />
          <figcaption class="visual-caption">
            <span class="visual-pill">${entry.scene}</span>
            <span class="visual-pill">${entry.ambient}</span>
          </figcaption>
        </figure>

        <div class="page-paper">
          <div class="page-topline">
            <p class="page-number">${formatIndex(index + 1)} / ${formatIndex(poems.length)}</p>
            <p class="page-ambient">${entry.mood}</p>
          </div>

          <div>
            <h3>${entry.title}</h3>
            <div class="page-meta">
              <span class="scene-chip">${entry.scene}</span>
              <p class="page-duration">${entry.duration}</p>
            </div>
          </div>

          <p class="page-note">${entry.note}</p>

          <div class="poem">
            <p>${renderPoemLines(entry.poem, entry.quoteIndex)}</p>
          </div>

          <div class="page-actions" aria-label="Audio and sharing controls">
            <button
              class="audio-button"
              type="button"
              data-action="read"
              data-index="${index}"
              aria-label="Read the current poem aloud"
            >
              <span class="wave" aria-hidden="true"><span></span><span></span><span></span></span>
              <span class="audio-label">Read Aloud</span>
            </button>
            <button
              class="audio-button"
              type="button"
              data-action="pause"
              data-index="${index}"
              aria-label="Pause or resume the current poem"
            >
              Pause
            </button>
            <button
              class="audio-button"
              type="button"
              data-action="stop"
              data-index="${index}"
              aria-label="Stop reading the current poem"
            >
              Stop
            </button>
            <button
              class="audio-button"
              type="button"
              data-action="copy"
              data-index="${index}"
              aria-label="Copy a highlighted line from this poem"
            >
              Copy Quote
            </button>
          </div>

          <details class="prompt">
            <summary>View image prompt</summary>
            <p>${entry.imagePrompt}</p>
          </details>
        </div>
      </div>
    </article>
  `;

  bookTrack.innerHTML = poems.map(renderPage).join("");

  const pages = Array.from(bookTrack.querySelectorAll(".book-page"));
  pageTotal.textContent = formatIndex(poems.length);

  const setTheme = (theme) => {
    document.body.dataset.theme = theme;
    themeToggle.setAttribute("aria-pressed", String(theme === "light"));
    themeToggle.textContent =
      theme === "light" ? "Switch to Dusk Mode" : "Switch to Light Mode";
    localStorage.setItem("poetry-book-theme", theme);
  };

  const savedTheme = localStorage.getItem("poetry-book-theme");
  if (savedTheme === "light" || savedTheme === "dusk") {
    setTheme(savedTheme);
  } else {
    setTheme("dusk");
  }

  const writeClipboardText = async (value) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }

    const helper = document.createElement("textarea");
    helper.value = value;
    helper.setAttribute("readonly", "");
    helper.style.position = "absolute";
    helper.style.left = "-9999px";
    document.body.appendChild(helper);
    helper.select();
    document.execCommand("copy");
    document.body.removeChild(helper);
  };

  const applyPalette = (entry) => {
    document.documentElement.style.setProperty("--accent", entry.palette.accent);
    document.documentElement.style.setProperty(
      "--accent-soft",
      entry.palette.accentSoft
    );
    document.documentElement.style.setProperty("--accent-glow", entry.palette.glow);
    document.documentElement.style.setProperty(
      "--accent-glow-soft",
      entry.palette.glowSoft
    );
  };

  const showToast = (message) => {
    clearTimeout(state.toastTimer);
    toast.textContent = message;
    toast.classList.add("is-visible");
    state.toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2200);
  };

  const updateSpeechButtons = () => {
    pages.forEach((page, index) => {
      const entry = poems[index];
      const readButton = page.querySelector('[data-action="read"]');
      const pauseButton = page.querySelector('[data-action="pause"]');
      const stopButton = page.querySelector('[data-action="stop"]');
      const isActive = state.activePoemId === entry.id;

      page.classList.toggle("is-speaking", isActive && !state.isPaused);
      page.classList.toggle("is-paused", isActive && state.isPaused);

      if (!state.speechSupported) {
        readButton.disabled = true;
        pauseButton.disabled = true;
        stopButton.disabled = true;
        pauseButton.textContent = "Pause";
        return;
      }

      readButton.disabled = false;
      pauseButton.disabled = !isActive;
      stopButton.disabled = !isActive;
      readButton.classList.toggle("is-active", isActive && !state.isPaused);
      pauseButton.classList.toggle("is-active", isActive && state.isPaused);
      stopButton.classList.remove("is-active");
      pauseButton.textContent = isActive && state.isPaused ? "Resume" : "Pause";
    });
  };

  const setSpeechStatus = (message) => {
    speechStatus.textContent = message;
  };

  const stopSpeech = (announce = false) => {
    if (!state.speechSupported) {
      return;
    }

    window.speechSynthesis.cancel();
    state.activeUtterance = null;
    state.activePoemId = null;
    state.isPaused = false;
    updateSpeechButtons();
    setSpeechStatus(announce ? "Reading stopped." : "");
  };

  const getVoices = () =>
    window.speechSynthesis
      .getVoices()
      .filter((voice) => voice.lang && voice.lang.toLowerCase().startsWith("en"));

  const pickVoice = () => {
    const voices = getVoices();
    state.voice =
      voices.find((voice) => /samantha|allison|daniel|karen/i.test(voice.name)) ||
      voices[0] ||
      null;
  };

  const readPoem = (index) => {
    if (!state.speechSupported) {
      setSpeechStatus("Read aloud is not supported in this browser.");
      return;
    }

    const entry = poems[index];
    if (!entry) {
      return;
    }

    const isSamePoem = state.activePoemId === entry.id;
    if (isSamePoem && state.isPaused) {
      window.speechSynthesis.resume();
      state.isPaused = false;
      updateSpeechButtons();
      setSpeechStatus(`Reading "${entry.title}" aloud.`);
      return;
    }

    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(
      `${entry.title}. ${entry.poem.join(" ")}`
    );

    utterance.lang = "en-US";
    utterance.rate = 0.92;
    utterance.pitch = 1.02;
    utterance.volume = 1;

    if (state.voice) {
      utterance.voice = state.voice;
    }

    utterance.onstart = () => {
      state.activePoemId = entry.id;
      state.activeUtterance = utterance;
      state.isPaused = false;
      updateSpeechButtons();
      setSpeechStatus(`Reading "${entry.title}" aloud.`);
    };

    utterance.onend = () => {
      state.activeUtterance = null;
      state.activePoemId = null;
      state.isPaused = false;
      updateSpeechButtons();
      setSpeechStatus(`Finished "${entry.title}".`);
    };

    utterance.onerror = () => {
      state.activeUtterance = null;
      state.activePoemId = null;
      state.isPaused = false;
      updateSpeechButtons();
      setSpeechStatus("Reading aloud was interrupted.");
    };

    window.speechSynthesis.speak(utterance);
  };

  const pauseOrResumeSpeech = (index) => {
    if (!state.speechSupported) {
      return;
    }

    const entry = poems[index];
    if (!entry || state.activePoemId !== entry.id) {
      return;
    }

    if (state.isPaused) {
      window.speechSynthesis.resume();
      state.isPaused = false;
      setSpeechStatus(`Reading "${entry.title}" aloud.`);
    } else {
      window.speechSynthesis.pause();
      state.isPaused = true;
      setSpeechStatus(`Paused "${entry.title}".`);
    }

    updateSpeechButtons();
  };

  const copyQuote = async (index) => {
    const entry = poems[index];
    if (!entry) {
      return;
    }

    const quote = `${entry.poem[entry.quoteIndex] || entry.poem[0]} — ${entry.title}`;

    try {
      await writeClipboardText(quote);
      showToast("Quote copied.");
    } catch (error) {
      showToast("Could not copy the quote.");
    }
  };

  const setCurrentIndex = (index, options = {}) => {
    if (!poems[index]) {
      return;
    }

    const hasChanged = index !== state.currentIndex;
    state.currentIndex = index;

    pages.forEach((page, pageIndex) => {
      page.classList.toggle("is-current", pageIndex === index);
    });

    const currentPoem = poems[index];
    pageCurrent.textContent = formatIndex(index + 1);
    currentScene.textContent = currentPoem.scene;
    currentDuration.textContent = currentPoem.duration;
    progressLine.style.width = `${((index + 1) / poems.length) * 100}%`;
    applyPalette(currentPoem);

    if (hasChanged && !options.preserveSpeech) {
      stopSpeech();
    }

    updateNavButtons();
  };

  const updateNavButtons = () => {
    prevPageButton.disabled = state.currentIndex === 0;
    nextPageButton.disabled = state.currentIndex === poems.length - 1;
  };

  const goToPage = (index, behavior) => {
    const page = pages[index];
    if (!page) {
      return;
    }

    const motionBehavior =
      behavior ?? (state.reduceMotion ? "auto" : "smooth");
    const left =
      page.offsetLeft - (bookTrack.clientWidth - page.clientWidth) / 2;

    bookTrack.scrollTo({
      left,
      behavior: motionBehavior
    });

    setCurrentIndex(index);
  };

  const syncCurrentPageFromScroll = () => {
    const trackCenter = bookTrack.scrollLeft + bookTrack.clientWidth / 2;
    let closestIndex = state.currentIndex;
    let closestDistance = Number.POSITIVE_INFINITY;

    pages.forEach((page, index) => {
      const pageCenter = page.offsetLeft + page.clientWidth / 2;
      const distance = Math.abs(pageCenter - trackCenter);
      const normalizedOffset = (pageCenter - trackCenter) / page.clientWidth;
      page.style.setProperty(
        "--page-offset",
        Math.max(-1, Math.min(1, normalizedOffset)).toFixed(3)
      );

      if (distance < closestDistance) {
        closestIndex = index;
        closestDistance = distance;
      }
    });

    if (closestIndex !== state.currentIndex) {
      setCurrentIndex(closestIndex);
    }
  };

  const handlePointerDrag = () => {
    let pointerId = null;
    let startX = 0;
    let startScrollLeft = 0;

    bookTrack.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) {
        return;
      }

      if (event.target.closest("button, summary, a")) {
        return;
      }

      state.isDragging = true;
      state.suppressClick = false;
      pointerId = event.pointerId;
      startX = event.clientX;
      startScrollLeft = bookTrack.scrollLeft;
      bookTrack.classList.add("is-dragging");
      bookTrack.setPointerCapture(pointerId);
    });

    bookTrack.addEventListener("pointermove", (event) => {
      if (!state.isDragging) {
        return;
      }

      const distance = event.clientX - startX;
      if (Math.abs(distance) > 6) {
        state.suppressClick = true;
      }

      bookTrack.scrollLeft = startScrollLeft - distance * 1.08;
    });

    const endDrag = () => {
      if (!state.isDragging) {
        return;
      }

      state.isDragging = false;
      bookTrack.classList.remove("is-dragging");

      if (pointerId !== null) {
        try {
          bookTrack.releasePointerCapture(pointerId);
        } catch (error) {
          // Ignore release errors from non-captured pointers.
        }
      }

      pointerId = null;
      window.setTimeout(() => {
        state.suppressClick = false;
      }, 20);
    };

    bookTrack.addEventListener("pointerup", endDrag);
    bookTrack.addEventListener("pointercancel", endDrag);
    bookTrack.addEventListener(
      "click",
      (event) => {
        if (!state.suppressClick) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
      },
      true
    );
  };

  const shareBook = async () => {
    const shareData = {
      title: "5-Hour Poetry Book",
      text: "A poetic digital book of short road-trip poems for weekend escapes.",
      url: window.location.href
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        showToast("Shared.");
        return;
      }

      await writeClipboardText(window.location.href);
      showToast("Link copied.");
    } catch (error) {
      showToast("Share was cancelled.");
    }
  };

  if (state.speechSupported) {
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
    setSpeechStatus("Read aloud is ready.");
  } else {
    setSpeechStatus("Read aloud is not supported in this browser.");
  }

  handlePointerDrag();
  setCurrentIndex(0, { preserveSpeech: true });
  syncCurrentPageFromScroll();
  updateSpeechButtons();

  bookTrack.addEventListener("scroll", () => {
    window.requestAnimationFrame(syncCurrentPageFromScroll);
  });

  bookTrack.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goToPage(Math.min(state.currentIndex + 1, poems.length - 1));
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goToPage(Math.max(state.currentIndex - 1, 0));
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.target.closest("button, input, textarea, summary")) {
      return;
    }

    if (event.key === "ArrowRight") {
      goToPage(Math.min(state.currentIndex + 1, poems.length - 1));
    }

    if (event.key === "ArrowLeft") {
      goToPage(Math.max(state.currentIndex - 1, 0));
    }
  });

  bookTrack.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) {
      return;
    }

    const index = Number(button.dataset.index);
    const action = button.dataset.action;

    if (action === "read") {
      readPoem(index);
    }

    if (action === "pause") {
      pauseOrResumeSpeech(index);
    }

    if (action === "stop") {
      stopSpeech(true);
    }

    if (action === "copy") {
      copyQuote(index);
    }
  });

  themeToggle.addEventListener("click", () => {
    const nextTheme = document.body.dataset.theme === "light" ? "dusk" : "light";
    setTheme(nextTheme);
  });

  openBookButton.addEventListener("click", () => {
    document
      .getElementById("poetry-book")
      .scrollIntoView({ behavior: state.reduceMotion ? "auto" : "smooth" });
    window.setTimeout(() => {
      goToPage(0);
      bookTrack.focus({ preventScroll: true });
    }, state.reduceMotion ? 0 : 320);
  });

  prevPageButton.addEventListener("click", () => {
    goToPage(Math.max(state.currentIndex - 1, 0));
  });

  nextPageButton.addEventListener("click", () => {
    goToPage(Math.min(state.currentIndex + 1, poems.length - 1));
  });

  shufflePageButton.addEventListener("click", () => {
    if (poems.length < 2) {
      return;
    }

    let nextIndex = state.currentIndex;
    while (nextIndex === state.currentIndex) {
      nextIndex = Math.floor(Math.random() * poems.length);
    }

    goToPage(nextIndex);
    showToast(`Jumped to ${poems[nextIndex].title}.`);
  });

  startAgainButton.addEventListener("click", () => {
    stopSpeech();
    goToPage(0);
    window.scrollTo({
      top: 0,
      behavior: state.reduceMotion ? "auto" : "smooth"
    });
  });

  shareBookButton.addEventListener("click", shareBook);

  window.addEventListener("resize", () => {
    window.requestAnimationFrame(() => {
      goToPage(state.currentIndex, "auto");
      syncCurrentPageFromScroll();
    });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopSpeech();
    }
  });
})();
