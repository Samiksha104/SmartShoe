/* ==========================================================
   navigation.js
   Handles the Navigation page: current location, destination
   input, start/stop navigation, and route display.

   IMPORTANT: No routing API is configured in this prototype.
   calculateRoute() is a clean, isolated function you can later
   connect to a real routing provider (e.g. Google Directions,
   Mapbox, OSRM). Until then, it clearly reports that no routing
   service is available — it never fabricates a route.
   ========================================================== */

   (function () {
    "use strict";
  
    // ---------------------------------------------------------
    // Config
    // ---------------------------------------------------------
  
    // Toggle this to true once a real routing API is wired up
    // inside calculateRoute() below.
    const ROUTING_API_CONFIGURED = false;
  
    const GEO_OPTIONS = {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 5000,
    };
  
    // ---------------------------------------------------------
    // DOM references
    // ---------------------------------------------------------
  
    const locationDot = document.getElementById("locationDot");
    const locationText = document.getElementById("locationText");
    const getLocationBtn = document.getElementById("getLocationBtn");
  
    const destinationInput = document.getElementById("destinationInput");
    const startNavBtn = document.getElementById("startNavBtn");
    const stopNavBtn = document.getElementById("stopNavBtn");
  
    const routeNotice = document.getElementById("routeNotice");
    const routeDistance = document.getElementById("routeDistance");
    const routeEta = document.getElementById("routeEta");
    const nextInstruction = document.getElementById("nextInstruction");
  
    // ---------------------------------------------------------
    // State
    // ---------------------------------------------------------
  
    let currentPosition = null; // { latitude, longitude }
    let watchId = null;
    let isNavigating = false;
  
    // ---------------------------------------------------------
    // Geolocation Service
    // ---------------------------------------------------------
  
    /**
     * Requests the current position once and updates the UI.
     * Never fabricates a location — if Geolocation is unsupported
     * or denied, this is shown clearly.
     */
    function requestCurrentLocation() {
      if (!("geolocation" in navigator)) {
        setLocationStatus(
          "neutral",
          "Geolocation is not supported in this browser."
        );
        return;
      }
  
      setLocationStatus("neutral", "Requesting location…");
  
      navigator.geolocation.getCurrentPosition(
        onLocationSuccess,
        onLocationError,
        GEO_OPTIONS
      );
    }
  
    /**
     * Starts a continuous location watch, used while navigation
     * is active so the UI can reflect live movement.
     */
    function startLocationWatch() {
      if (!("geolocation" in navigator)) return;
  
      watchId = navigator.geolocation.watchPosition(
        onLocationSuccess,
        onLocationError,
        GEO_OPTIONS
      );
    }
  
    function stopLocationWatch() {
      if (watchId !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    }
  
    function onLocationSuccess(position) {
      currentPosition = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
  
      setLocationStatus(
        "safe",
        `Lat ${currentPosition.latitude.toFixed(5)}, ` +
          `Lng ${currentPosition.longitude.toFixed(5)}`
      );
  
      // If navigation is active, recompute the route as position updates.
      if (isNavigating) {
        const destination = destinationInput.value.trim();
        runRouteCalculation(currentPosition, destination);
      }
    }
  
    function onLocationError(error) {
      let message = "Unable to retrieve location.";
  
      switch (error.code) {
        case error.PERMISSION_DENIED:
          message = "Location permission denied.";
          break;
        case error.POSITION_UNAVAILABLE:
          message = "Location information is unavailable.";
          break;
        case error.TIMEOUT:
          message = "Location request timed out.";
          break;
      }
  
      setLocationStatus("danger", message);
    }
  
    function setLocationStatus(level, text) {
      locationDot.className = `status-dot status-dot--${level}`;
      locationText.textContent = text;
    }
  
    // ---------------------------------------------------------
    // Route Service
    // ---------------------------------------------------------
  
    /**
     * calculateRoute(origin, destination)
     *
     * Clean entry point for route calculation. Currently returns
     * a "not configured" result because no routing API is wired
     * up. Replace the body of this function with a real API call
     * (fetch to a routing provider) when one is available — the
     * rest of the app already expects this shape of return value,
     * so no other code needs to change.
     *
     * @param {{latitude:number, longitude:number}|null} origin
     * @param {string} destination
     * @returns {Promise<{
     *   configured: boolean,
     *   distanceText: string,
     *   etaText: string,
     *   instruction: string,
     *   error?: string
     * }>}
     */
    async function calculateRoute(origin, destination) {
      if (!ROUTING_API_CONFIGURED) {
        return {
          configured: false,
          distanceText: "—",
          etaText: "—",
          instruction: "Routing service not configured.",
        };
      }
  
      // ---- Example shape for a future real implementation ----
      // const response = await fetch("https://your-routing-api.example.com/route", {
      //   method: "POST",
      //   headers: { "Content-Type": "application/json" },
      //   body: JSON.stringify({ origin, destination }),
      // });
      // const data = await response.json();
      // return {
      //   configured: true,
      //   distanceText: data.distanceText,
      //   etaText: data.etaText,
      //   instruction: data.nextInstruction,
      // };
  
      return {
        configured: false,
        distanceText: "—",
        etaText: "—",
        instruction: "Routing service not configured.",
      };
    }
  
    async function runRouteCalculation(origin, destination) {
      const result = await calculateRoute(origin, destination);
  
      routeDistance.textContent = result.distanceText;
      routeEta.textContent = result.etaText;
      nextInstruction.textContent = result.instruction;
  
      routeNotice.hidden = result.configured;
      if (result.error) {
        routeNotice.hidden = false;
        routeNotice.textContent = result.error;
      } else if (!result.configured) {
        routeNotice.textContent = "Routing service not configured.";
      }
    }
  
    // ---------------------------------------------------------
    // Navigation start / stop
    // ---------------------------------------------------------
  
    function startNavigation() {
      const destination = destinationInput.value.trim();
  
      if (!destination) {
        destinationInput.focus();
        setLocationStatus(
          locationDot.classList.contains("status-dot--safe")
            ? "safe"
            : "neutral",
          locationText.textContent
        );
        nextInstruction.textContent = "Enter a destination to begin.";
        return;
      }
  
      isNavigating = true;
      startNavBtn.disabled = true;
      stopNavBtn.disabled = false;
      destinationInput.disabled = true;
  
      startLocationWatch();
      runRouteCalculation(currentPosition, destination);
    }
  
    function stopNavigation() {
      isNavigating = false;
      startNavBtn.disabled = false;
      stopNavBtn.disabled = true;
      destinationInput.disabled = false;
  
      stopLocationWatch();
  
      routeDistance.textContent = "—";
      routeEta.textContent = "—";
      nextInstruction.textContent = "No active navigation.";
      routeNotice.hidden = true;
    }
  
    // ---------------------------------------------------------
    // Event wiring
    // ---------------------------------------------------------
  
    getLocationBtn.addEventListener("click", requestCurrentLocation);
    startNavBtn.addEventListener("click", startNavigation);
    stopNavBtn.addEventListener("click", stopNavigation);
  
    // Request location once on page load so "Current Location"
    // is populated without requiring an extra tap, if permission
    // is already granted. If not, the button remains available.
    requestCurrentLocation();
  
    // Expose calculateRoute for reuse by other pages (e.g. voice.js
    // "Navigate to [destination]" command) without duplicating logic.
    window.SmartShoeNavigation = {
      calculateRoute,
    };
  })();