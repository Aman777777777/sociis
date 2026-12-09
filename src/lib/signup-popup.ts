const STORAGE_KEY = "sociis-email-updates-shown";

export function initializeSignupPopup(documentRef: Document = document): () => void {
  const view = documentRef.defaultView;
  if (!view) return () => {};

  const panel = documentRef.querySelector<HTMLElement>("#signup-panel");
  const title = documentRef.querySelector<HTMLElement>("#signup-title");
  const closeButton = documentRef.querySelector<HTMLButtonElement>("#signup-close");
  const openLink = documentRef.querySelector<HTMLAnchorElement>("#email-updates-open");
  const form = documentRef.querySelector<HTMLFormElement>("#signup-form");
  const emailInput = documentRef.querySelector<HTMLInputElement>("#signup-email");
  const emailError = documentRef.querySelector<HTMLElement>("#signup-email-error");
  const consentInput = documentRef.querySelector<HTMLInputElement>("#signup-consent");
  const consentError = documentRef.querySelector<HTMLElement>("#signup-consent-error");
  const successMessage = documentRef.querySelector<HTMLElement>("#signup-success");

  if (
    !panel ||
    !title ||
    !closeButton ||
    !openLink ||
    !form ||
    !emailInput ||
    !emailError ||
    !consentInput ||
    !consentError ||
    !successMessage
  ) {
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

  const clearFormState = () => {
    form.reset();
    emailError.textContent = "";
    emailError.hidden = true;
    emailInput.removeAttribute("aria-invalid");
    consentError.textContent = "";
    consentError.hidden = true;
    consentInput.removeAttribute("aria-invalid");
    successMessage.hidden = true;
  };

  const closePanel = () => {
    if (!isOpen) return;
    panel.hidden = true;
    isOpen = false;
    clearFormState();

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

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();

    const emailIsValid = emailInput.value.trim().length > 0 && emailInput.validity.valid;
    const consentIsValid = consentInput.checked;
    emailError.textContent = emailIsValid ? "" : "Enter a valid email address.";
    emailError.hidden = emailIsValid;
    emailInput.setAttribute("aria-invalid", String(!emailIsValid));
    consentError.textContent = consentIsValid
      ? ""
      : "Please tick the box to opt in to email updates.";
    consentError.hidden = consentIsValid;
    consentInput.setAttribute("aria-invalid", String(!consentIsValid));

    if (!emailIsValid || !consentIsValid) {
      (emailIsValid ? consentInput : emailInput).focus();
      return;
    }

    clearFormState();
    successMessage.hidden = false;
  };

  const clearEmailError = () => {
    if (emailInput.value.trim() && emailInput.validity.valid) {
      emailError.textContent = "";
      emailError.hidden = true;
      emailInput.removeAttribute("aria-invalid");
    }
  };

  const clearConsentError = () => {
    if (consentInput.checked) {
      consentError.textContent = "";
      consentError.hidden = true;
      consentInput.removeAttribute("aria-invalid");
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
  form.addEventListener("submit", handleSubmit);
  emailInput.addEventListener("input", clearEmailError);
  consentInput.addEventListener("change", clearConsentError);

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
    form.removeEventListener("submit", handleSubmit);
    emailInput.removeEventListener("input", clearEmailError);
    consentInput.removeEventListener("change", clearConsentError);
  };
}
