/* ==========================================================
   emergency.js
   Handles the Emergency page: confirmation dialog, obtaining
   GPS coordinates, building a shareable message, and using the
   Web Share API where supported.

   SAFETY RULES:
   - Never fabricate a GPS location.
   - Never claim a message was "sent" or "shared" unless the
     browser API itself confirms success.
   - Never contact emergency services automatically.
   ========================================================== */

   (function () {
    "use strict";
  
    // ---------------------------------------------------------
    // Config
    // ---------------------------------------------------------
  
    const GEO_OPTIONS = {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0, // always get a fresh fix for emergencies
    };
  
    const STATUS = {
      READY: "READY",
      LOCATING: "LOCATING…",
      LOCATION_FOUND: "LOCATION FOUND",
      SHARE_READY: "SHARE READY",
      ERROR: "ERROR",
    };
  
    // ---------------------------------------------------------
    // DOM references
    // ---------------------------------------------------------
  
    const emergencyDot = document.getElementById("emergencyDot");
    const emergencyStatusText = document.getElementById("emergencyStatusText");
    const emergencyBtn = document.getElementById("emergencyBtn");
  
    const confirmOverlay = document.getElementById("confirmOverlay");
    const confirmYes = document.getElementById("confirmYes");
    const confirmNo = document.getElementById("confirmNo");
  
    const locationCard = document.getElementById("locationCard");
    const latValue = document.getElementById("latValue");
    const lngValue = document.getElementById("lngValue");
    const shareMessage = document.getElementById("shareMessage");
  
    const shareBtn = document.getElementById("shareBtn");
    const copyBtn = document.getElementById("copyBtn");
    const shareResult = document.getElementById("shareResult");
  
    // ---------------------------------------------------------
    // Status helpers
    // ---------------------------------------------------------
  
    function setStatus(level, label) {
      // level: "neutral" | "safe" | "warning" | "danger"
      emergencyDot.className = `status-dot status-dot--${level}`;
      emergencyStatusText.textContent = label;
    }
  
    function showShareResult(text, level) {
      shareResult.hidden = false;
      shareResult.textContent = text;
      shareResult.className = `notice notice--${level === "error" ? "warning" : "info"}`;
    }
  
    // ---------------------------------------------------------
    // Confirmation dialog
    // ---------------------------------------------------------
  
    function openConfirmDialog() {
      confirmOverlay.hidden = false;
      confirmYes.focus();
    }
  
    function closeConfirmDialog() {
      confirmOverlay.hidden = true;
      emergencyBtn.focus();
    }
  
    emergencyBtn.addEventListener("click", openConfirmDialog);
    confirmNo.addEventListener("click", closeConfirmDialog);
  
    confirmOverlay.addEventListener("click", (event) => {
      if (event.target === confirmOverlay) closeConfirmDialog();
    });
  
    confirmYes.addEventListener("click", () => {
      closeConfirmDialog();
      triggerEmergency();
    });
  
    // ---------------------------------------------------------
    // Emergency flow
    // ---------------------------------------------------------
  
    function triggerEmergency() {
      if (!("geolocation" in navigator)) {
        setStatus("danger", STATUS.ERROR);
        showShareResult(
          "Geolocation is not supported in this browser. Location could not be found.",
          "error"
        );
        return;
      }
  
      setStatus("warning", STATUS.LOCATING);
      locationCard.hidden = true;
      shareBtn.disabled = true;
      copyBtn.disabled = true;
      shareResult.hidden = true;
  
      navigator.geolocation.getCurrentPosition(
        onLocationSuccess,
        onLocationError,
        GEO_OPTIONS
      );
    }
  
    function onLocationSuccess(position) {
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
  
      latValue.textContent = latitude.toFixed(6);
      lngValue.textContent = longitude.toFixed(6);
  
      const message = buildShareMessage(latitude, longitude);
      shareMessage.value = message;
  
      locationCard.hidden = false;
      shareBtn.disabled = false;
      copyBtn.disabled = false;
  
      setStatus("safe", STATUS.LOCATION_FOUND);
  
      // A short delay lets the label reflect that the message is
      // now ready to send, without implying anything was sent yet.
      setStatus("safe", STATUS.SHARE_READY);
    }
  
    function onLocationError(error) {
      let message = "Unable to retrieve your location.";
  
      switch (error.code) {
        case error.PERMISSION_DENIED:
          message = "Location permission denied. Cannot find your position.";
          break;
        case error.POSITION_UNAVAILABLE:
          message = "Location information is unavailable.";
          break;
        case error.TIMEOUT:
          message = "Location request timed out.";
          break;
      }
  
      setStatus("danger", STATUS.ERROR);
      showShareResult(message, "error");
    }
  
    function buildShareMessage(latitude, longitude) {
      const mapsUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
      return (
        `SmartShoe Emergency Alert.\n` +
        `I may need help. My current location is:\n` +
        `${mapsUrl}`
      );
    }
  
    // ---------------------------------------------------------
    // Share / copy actions
    // ---------------------------------------------------------
  
    shareBtn.addEventListener("click", async () => {
      const text = shareMessage.value;
  
      if (!("share" in navigator)) {
        showShareResult(
          "Sharing is not supported in this browser. Please copy the message instead.",
          "error"
        );
        return;
      }
  
      try {
        await navigator.share({
          title: "SmartShoe Emergency Alert",
          text,
        });
        // navigator.share() resolving means the browser confirmed
        // the share sheet completed successfully.
        showShareResult("Location shared successfully.", "success");
      } catch (error) {
        // AbortError means the user cancelled the share sheet — not a failure.
        if (error.name === "AbortError") {
          showShareResult("Share cancelled.", "error");
        } else {
          showShareResult(
            "Location could not be shared. Please copy the message instead.",
            "error"
          );
        }
      }
    });
  
    copyBtn.addEventListener("click", async () => {
      const text = shareMessage.value;
  
      try {
        if ("clipboard" in navigator) {
          await navigator.clipboard.writeText(text);
          showShareResult("Message copied to clipboard.", "success");
        } else {
          // Fallback for browsers without the async Clipboard API.
          shareMessage.removeAttribute("readonly");
          shareMessage.focus();
          shareMessage.select();
          const copied = document.execCommand("copy");
          shareMessage.setAttribute("readonly", "true");
          showShareResult(
            copied
              ? "Message copied to clipboard."
              : "Could not copy automatically. Please select and copy manually.",
            copied ? "success" : "error"
          );
        }
      } catch (error) {
        showShareResult(
          "Could not copy automatically. Please select and copy manually.",
          "error"
        );
      }
    });
  
    // ---------------------------------------------------------
    // Initial state
    // ---------------------------------------------------------
  
    setStatus("neutral", STATUS.READY);
  })();