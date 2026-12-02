(() => {
  const consentKey = "sociis.analytics.consent";
  const measurementId = "G-W9N5R6N5GJ";
  let consent;

  try {
    consent = JSON.parse(window.localStorage.getItem(consentKey));
  } catch {
    return;
  }

  if (
    consent?.choice !== "granted" ||
    typeof consent.expiresAt !== "number" ||
    consent.expiresAt <= Date.now()
  ) {
    return;
  }

  window.dataLayer = window.dataLayer || [];
  window.gtag =
    window.gtag ||
    function gtag() {
      window.dataLayer.push(arguments);
    };

  window.gtag("consent", "default", { analytics_storage: "denied" });
  window.gtag("consent", "update", { analytics_storage: "granted" });
  window.gtag("js", new Date());
  window.gtag("config", measurementId, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  if (!document.getElementById("sociis-google-analytics")) {
    const script = document.createElement("script");
    script.id = "sociis-google-analytics";
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
  }
})();
