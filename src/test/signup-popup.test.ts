import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import bodyHtml from "@/content/body.html?raw";
import { initializeSignupPopup } from "@/lib/signup-popup";

let cleanup: (() => void) | undefined;
let panel: HTMLElement;
let openLink: HTMLAnchorElement;

function mountSignupPanel() {
  const parsed = new DOMParser().parseFromString(bodyHtml, "text/html");
  const sourcePanel = parsed.querySelector<HTMLElement>("#signup-panel");
  const sourceLink = parsed.querySelector<HTMLAnchorElement>("#email-updates-open");
  if (!sourcePanel || !sourceLink) throw new Error("Signup markup is missing from the homepage.");

  document.body.replaceChildren(sourceLink.cloneNode(true), sourcePanel.cloneNode(true));
  panel = document.querySelector<HTMLElement>("#signup-panel")!;
  openLink = document.querySelector<HTMLAnchorElement>("#email-updates-open")!;
  cleanup = initializeSignupPopup();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  sessionStorage.clear();
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("email updates preview", () => {
  it("shows active marketing consent and identifies the local-only preview", () => {
    mountSignupPanel();

    expect(document.querySelector(".signup-copy")).toHaveTextContent(
      "This preview does not send emails or save your details.",
    );
    expect(document.querySelector("#signup-consent")).toBeRequired();
    expect(document.querySelector(".signup-consent")).toHaveTextContent(
      "Yes, I would like sociisgroup to email me about BEE, partnerships and upcoming gatherings.",
    );
    expect(document.querySelector(".signup-demo-note")).toHaveTextContent(
      "does not submit your email or record your choice",
    );
  });

  it("opens after 8 seconds and 32px of scrolling without moving keyboard focus", () => {
    mountSignupPanel();
    openLink.focus();

    vi.advanceTimersByTime(8_000);
    Object.defineProperty(window, "scrollY", { configurable: true, value: 32 });
    window.dispatchEvent(new Event("scroll"));

    expect(panel).not.toHaveAttribute("hidden");
    expect(document.activeElement).toBe(openLink);
  });

  it("opens after 12 seconds of visible reading without requiring a scroll", () => {
    mountSignupPanel();

    vi.advanceTimersByTime(12_000);

    expect(panel).not.toHaveAttribute("hidden");
  });

  it("defers automatic opening while a dialog or cookie consent panel is visible", async () => {
    mountSignupPanel();
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    document.body.append(dialog);

    vi.advanceTimersByTime(12_000);
    expect(panel).toHaveAttribute("hidden");

    dialog.removeAttribute("open");
    await Promise.resolve();
    expect(panel).not.toHaveAttribute("hidden");

    panel.hidden = true;
    sessionStorage.clear();
    cleanup?.();
    cleanup = undefined;
    document.body.replaceChildren(openLink.cloneNode(true), panel.cloneNode(true));
    panel = document.querySelector<HTMLElement>("#signup-panel")!;
    openLink = document.querySelector<HTMLAnchorElement>("#email-updates-open")!;
    cleanup = initializeSignupPopup();
    panel.hidden = true;

    const cookiePanel = document.createElement("section");
    cookiePanel.className = "analytics-consent-panel";
    document.body.append(cookiePanel);
    vi.advanceTimersByTime(12_000);
    expect(panel).toHaveAttribute("hidden");

    cookiePanel.remove();
    await Promise.resolve();
    expect(panel).not.toHaveAttribute("hidden");
  });

  it("moves focus into the panel manually and returns it on close or Escape", () => {
    mountSignupPanel();

    fireEvent.click(openLink);
    expect(document.activeElement).toHaveAttribute("id", "signup-title");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(panel).toHaveAttribute("hidden");
    expect(document.activeElement).toBe(openLink);

    fireEvent.click(openLink);
    fireEvent.click(document.querySelector("#signup-close")!);
    expect(document.activeElement).toBe(openLink);
  });

  it("validates email and opt-in locally, then shows a non-submission demo confirmation", () => {
    mountSignupPanel();
    fireEvent.click(openLink);

    const form = document.querySelector<HTMLFormElement>("#signup-form")!;
    const email = document.querySelector<HTMLInputElement>("#signup-email")!;
    const consent = document.querySelector<HTMLInputElement>("#signup-consent")!;
    const emailError = document.querySelector<HTMLElement>("#signup-email-error")!;
    const consentError = document.querySelector<HTMLElement>("#signup-consent-error")!;
    const success = document.querySelector<HTMLElement>("#signup-success")!;

    fireEvent.submit(form);
    expect(emailError).not.toHaveAttribute("hidden");
    expect(consentError).not.toHaveAttribute("hidden");

    email.value = "not-an-email";
    consent.checked = true;
    fireEvent.submit(form);
    expect(emailError).not.toHaveAttribute("hidden");
    expect(consentError).toHaveAttribute("hidden");

    email.value = "person@example.com";
    fireEvent.submit(form);
    expect(success).not.toHaveAttribute("hidden");
    expect(success).toHaveTextContent("no subscription was created");
    expect(success).toHaveTextContent("Pipedrive");
    expect(email).toHaveValue("");
    expect(consent).not.toBeChecked();
  });
});
