const STORAGE_KEY = "sociis-email-updates-shown";

export function initializeSignupPopup(documentRef: Document = document): () => void {
  const view = documentRef.defaultView;
  if (!view) return () => {};

  const panel = documentRef.querySelector<HTMLElement>("#signup-panel");
  const title = documentRef.querySelector<HTMLElement>("#signup-title");
  const closeButton = documentRef.querySelector<HTMLButtonElement>("#signup-close");
  const openLink = documentRef.querySelector<HTMLAnchorElement>("#email-updates-open");
  const embed = documentRef.querySelector<HTMLElement>("#signup-panel .pipedriveWebForms");

  if (!panel || !title || !closeButton || !openLink || !embed) {
    throw new Error("The email updates panel is missing required markup.");
  }

  let storage: Storage | null = null;
  try {
    storage = view.sessionStorage;
  } catch (error) {
    console.warn("Email updates will only be shown once on this page.", error);
  }

  let shownThisVisit = false;
  try {
    shownThisVisit = storage?.getItem(STORAGE_KEY) === "true";
  } catch (error) {
    console.warn("Email updates will only be shown once on this page.", error);
  }

  let isOpen = false;
  let pipedriveLoader: HTMLScriptElement | null = null;
  let returnFocusTarget: HTMLElement | null = null;
  let accumulatedReadingMs = 0;
  let visibleSince = documentRef.visibilityState === "visible" ? Date.now() : null;

  const saveShownState = () => {
    shownThisVisit = true;
    try {
      storage?.setItem(STORAGE_KEY, "true");
    } catch (error) {
      console.warn("Email updates will only be shown once on this page.", error);
    }
  };

  const readingTimeMs = () =>
    accumulatedReadingMs + (visibleSince === null ? 0 : Date.now() - visibleSince);

  const isDeferredByUi = () =>
    documentRef.querySelector(
      'dialog[open], [role="dialog"][aria-modal="true"], .analytics-consent-panel:not([hidden]), form:focus-within',
    ) !== null;

  const syncViewportHeight = () => {
    if (view.visualViewport) {
      const viewport = view.visualViewport;
      const keyboardOffset = Math.max(0, view.innerHeight - (viewport.height + viewport.offsetTop));
      panel.style.setProperty("--signup-viewport-height", `${viewport.height}px`);
      panel.style.setProperty("--signup-viewport-offset", `${keyboardOffset}px`);
    }
  };

  const closePanel = () => {
    if (!isOpen) return;
    panel.hidden = true;
    isOpen = false;

    const target = returnFocusTarget;
    returnFocusTarget = null;
    if (
      target &&
      target !== documentRef.body &&
      target.isConnected &&
      !target.closest("[hidden]")
    ) {
      target.focus({ preventScroll: true });
    }
  };

  const openPanel = (automatic: boolean, trigger?: HTMLElement) => {
    if (isOpen) return;
    const activeElement = documentRef.activeElement;
    returnFocusTarget = automatic
      ? activeElement instanceof view.HTMLElement
        ? activeElement
        : null
      : (trigger ?? null);
    panel.hidden = false;
    isOpen = true;
    saveShownState();
    syncViewportHeight();

    if (!pipedriveLoader) {
      pipedriveLoader = documentRef.createElement("script");
      pipedriveLoader.src = "https://webforms.pipedrive.com/f/loader";
      pipedriveLoader.async = true;
      documentRef.body.appendChild(pipedriveLoader);
    }

    if (!automatic) title.focus({ preventScroll: true });
  };

  const maybeAutoOpen = () => {
    if (shownThisVisit || isOpen || documentRef.visibilityState !== "visible" || isDeferredByUi()) {
      return;
    }

    const elapsed = readingTimeMs();
    const scrolledEnough = view.scrollY >= 32;
    if ((elapsed >= 8_000 && scrolledEnough) || elapsed >= 12_000) {
      openPanel(true);
    }
  };

  const handleVisibilityChange = () => {
    const now = Date.now();
    if (documentRef.visibilityState === "visible") {
      if (visibleSince === null) visibleSince = now;
      maybeAutoOpen();
      return;
    }

    if (visibleSince !== null) {
      accumulatedReadingMs += now - visibleSince;
      visibleSince = null;
    }
  };

  const handleOpenLink = (event: MouseEvent) => {
    event.preventDefault();
    openPanel(false, openLink);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && isOpen && !documentRef.querySelector("dialog[open]")) {
      event.preventDefault();
      closePanel();
    }
  };

  const handleOutsideDialogMutation = () => maybeAutoOpen();

  openLink.addEventListener("click", handleOpenLink);
  closeButton.addEventListener("click", closePanel);
  documentRef.addEventListener("keydown", handleKeyDown);
  documentRef.addEventListener("visibilitychange", handleVisibilityChange);
  view.addEventListener("scroll", maybeAutoOpen, { passive: true });
  view.addEventListener("resize", syncViewportHeight, { passive: true });
  view.visualViewport?.addEventListener("resize", syncViewportHeight, { passive: true });
  view.visualViewport?.addEventListener("scroll", syncViewportHeight, { passive: true });
  const observer = new view.MutationObserver(handleOutsideDialogMutation);
  if (documentRef.body) {
    observer.observe(documentRef.body, {
      attributes: true,
      attributeFilter: ["aria-modal", "class", "hidden", "open"],
      childList: true,
      subtree: true,
    });
  }

  const timer = view.setInterval(maybeAutoOpen, 500);
  maybeAutoOpen();
  syncViewportHeight();

  return () => {
    view.clearInterval(timer);
    observer.disconnect();
    openLink.removeEventListener("click", handleOpenLink);
    closeButton.removeEventListener("click", closePanel);
    documentRef.removeEventListener("keydown", handleKeyDown);
    documentRef.removeEventListener("visibilitychange", handleVisibilityChange);
    view.removeEventListener("scroll", maybeAutoOpen);
    view.removeEventListener("resize", syncViewportHeight);
    view.visualViewport?.removeEventListener("resize", syncViewportHeight);
    view.visualViewport?.removeEventListener("scroll", syncViewportHeight);
    pipedriveLoader?.remove();
  };
}
