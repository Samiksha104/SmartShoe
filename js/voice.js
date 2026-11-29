// js/voice.js
// Voice Assistant Service.
// Owns Speech Recognition (listening) and Speech Synthesis (speaking).
// UI code (voice.html) only calls the public functions exposed at the
// bottom of this file — it never touches the Web Speech API directly.

/* ============================================================
   SUPPORT DETECTION
   ============================================================ */
   const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition || null;
   const speechRecognitionSupported = !!SpeechRecognitionAPI;
   const speechSynthesisSupported = "speechSynthesis" in window;
   
   let recognizer = null;
   let isListening = false;
   
   /* ============================================================
      OBSTACLE ALERT THRESHOLDS
      NOTE: duplicated from dashboard.js for now. When alerts.js is
      built, both should read from that shared module instead.
      ============================================================ */
   const THRESHOLDS = {
     dangerCm: 20,
     warningCm: 50,
     groundDangerCm: 10,
   };
   
   function classifyDistance(cm) {
     if (cm <= THRESHOLDS.dangerCm) return "danger";
     if (cm <= THRESHOLDS.warningCm) return "warning";
     return "safe";
   }
   
   function classifyGround(cm) {
     return cm <= THRESHOLDS.groundDangerCm ? "danger" : "safe";
   }
   
   /* ============================================================
      COOLDOWN / DEBOUNCE FOR SPOKEN ALERTS
      Prevents the assistant from repeating the same obstacle
      warning every time a new sensor reading arrives (every ~500ms-1s).
      ============================================================ */
   const ALERT_COOLDOWN_MS = 8000; // minimum gap between repeats of the SAME state
   
   const alertMemory = {
     front: { lastState: "safe", lastSpokenAt: 0 },
     left: { lastState: "safe", lastSpokenAt: 0 },
     right: { lastState: "safe", lastSpokenAt: 0 },
     ground: { lastState: "safe", lastSpokenAt: 0 },
   };
   
   /**
    * Decides whether a given sensor's alert should be spoken right now.
    * Speaks immediately on a STATE CHANGE (e.g. safe -> danger).
    * While a state persists, only repeats after ALERT_COOLDOWN_MS.
    * Never speaks anything while state stays "safe".
    */
   function shouldSpeakAlert(key, state) {
     const memory = alertMemory[key];
     const now = Date.now();
   
     if (state === "safe") {
       memory.lastState = state;
       return false;
     }
   
     const stateChanged = memory.lastState !== state;
     const cooldownElapsed = now - memory.lastSpokenAt >= ALERT_COOLDOWN_MS;
   
     if (stateChanged || cooldownElapsed) {
       memory.lastState = state;
       memory.lastSpokenAt = now;
       return true;
     }
   
     return false;
   }
   
   /**
    * Subscribes to live sensor data and speaks obstacle warnings
    * with cooldown/debounce applied per sensor.
    */
   function startObstacleAnnouncements() {
     if (!window.SensorService) {
       console.error("voice.js: SensorService not found — check script order.");
       return;
     }
   
     window.SensorService.subscribeToSensorUpdates((data) => {
       const frontState = classifyDistance(data.front);
       const leftState = classifyDistance(data.left);
       const rightState = classifyDistance(data.right);
       const groundState = classifyGround(data.down);
   
       if (shouldSpeakAlert("front", frontState)) {
         speak(
           frontState === "danger"
             ? `Danger. The obstacle is ${Math.round(data.front)} centimeters ahead.`
             : `Caution. An obstacle is ${Math.round(data.front)} centimeters ahead.`
         );
       } else if (shouldSpeakAlert("left", leftState)) {
         speak("Obstacle on your left.");
       } else if (shouldSpeakAlert("right", rightState)) {
         speak("Obstacle on your right.");
       } else if (shouldSpeakAlert("ground", groundState)) {
         speak("Warning. Possible drop ahead.");
       }
     });
   }
   
   /* ============================================================
      SPEECH SYNTHESIS (speaking)
      ============================================================ */
   
   /**
    * Speaks the given text aloud, if supported. Cancels any
    * currently-speaking utterance first so responses don't overlap.
    */
   function speak(text) {
     if (!speechSynthesisSupported || !text) return;
   
     window.speechSynthesis.cancel();
     const utterance = new SpeechSynthesisUtterance(text);
     utterance.rate = 1;
     utterance.pitch = 1;
     window.speechSynthesis.speak(utterance);
   }
   
   /* ============================================================
      SPEECH RECOGNITION (listening) + COMMAND HANDLING
      ============================================================ */
   
   // Callbacks the UI can register to react to recognition events.
   let onTranscriptCallback = null;
   let onListeningChangeCallback = null;
   
   function onTranscript(callback) {
     onTranscriptCallback = callback;
   }
   
   function onListeningChange(callback) {
     onListeningChangeCallback = callback;
   }
   
   function initRecognizer() {
     if (!speechRecognitionSupported) return null;
   
     const recognition = new SpeechRecognitionAPI();
     recognition.lang = "en-US";
     recognition.continuous = false;
     recognition.interimResults = false;
     recognition.maxAlternatives = 1;
   
     recognition.onstart = () => {
       isListening = true;
       if (onListeningChangeCallback) onListeningChangeCallback(true);
     };
   
     recognition.onend = () => {
       isListening = false;
       if (onListeningChangeCallback) onListeningChangeCallback(false);
     };
   
     recognition.onerror = (event) => {
       isListening = false;
       if (onListeningChangeCallback) onListeningChangeCallback(false);
       console.error("voice.js: recognition error", event.error);
       speak("Sorry, I didn't catch that.");
     };
   
     recognition.onresult = (event) => {
       const transcript = event.results[0][0].transcript.trim();
       if (onTranscriptCallback) onTranscriptCallback(transcript);
       handleVoiceCommand(transcript);
     };
   
     return recognition;
   }
   
   /**
    * Starts listening for a single command.
    * Must be called from a real user gesture (mic button click).
    */
   function startListening() {
     if (!speechRecognitionSupported) return;
     if (!recognizer) recognizer = initRecognizer();
     if (isListening) return;
   
     try {
       recognizer.start();
     } catch (err) {
       console.error("voice.js: failed to start recognition", err);
     }
   }
   
   function stopListening() {
     if (recognizer && isListening) {
       recognizer.stop();
     }
   }
   
   /* ============================================================
      COMMAND PARSING
      ============================================================ */
   
   /**
    * Matches a recognized transcript to a known command and executes it.
    * Unknown phrases get a clear "not recognized" response instead of
    * silently doing nothing.
    */
   function handleVoiceCommand(rawTranscript) {
     const text = rawTranscript.toLowerCase();
   
     if (text.includes("where am i")) {
       handleWhereAmI();
       return;
     }
   
     if (text.includes("in front")) {
       const data = window.SensorService ? window.SensorService.getSensorData() : null;
       speak(data ? `There is an obstacle ${Math.round(data.front)} centimeters ahead.` : "Sensor data is unavailable.");
       return;
     }
   
     if (text.includes("left")) {
       const data = window.SensorService ? window.SensorService.getSensorData() : null;
       speak(data ? `The left sensor reads ${Math.round(data.left)} centimeters.` : "Sensor data is unavailable.");
       return;
     }
   
     if (text.includes("right")) {
       const data = window.SensorService ? window.SensorService.getSensorData() : null;
       speak(data ? `The right sensor reads ${Math.round(data.right)} centimeters.` : "Sensor data is unavailable.");
       return;
     }
   
     if (text.includes("battery")) {
       const data = window.SensorService ? window.SensorService.getSensorData() : null;
       speak(data ? `Battery level is ${Math.round(data.battery)} percent.` : "Battery data is unavailable.");
       return;
     }
   
     if (text.includes("start navigation")) {
       speak("Starting navigation.");
       window.dispatchEvent(new CustomEvent("smartshoe:startNavigation"));
       window.location.href = "navigation.html";
       return;
     }
   
     if (text.includes("stop navigation")) {
       speak("Stopping navigation.");
       window.dispatchEvent(new CustomEvent("smartshoe:stopNavigation"));
       return;
     }
   
     if (text.includes("emergency")) {
       speak("Opening the emergency page.");
       window.location.href = "emergency.html";
       return;
     }
   
     speak("Sorry, I didn't understand that command.");
   }
   
   /**
    * "Where am I?" uses the real browser Geolocation API.
    * Never fabricates a location — if it's unavailable or denied,
    * that is stated clearly instead of guessing.
    */
   function handleWhereAmI() {
     if (!("geolocation" in navigator)) {
       speak("Location services are not supported on this device.");
       return;
     }
   
     speak("Getting your location.");
     navigator.geolocation.getCurrentPosition(
       (position) => {
         const lat = position.coords.latitude.toFixed(5);
         const lon = position.coords.longitude.toFixed(5);
         speak(`Your current location is approximately latitude ${lat}, longitude ${lon}.`);
       },
       (error) => {
         console.error("voice.js: geolocation error", error);
         speak("I could not get your location. Please check location permissions.");
       },
       { enableHighAccuracy: true, timeout: 8000 }
     );
   }
   
   /* ============================================================
      PUBLIC API
      ============================================================ */
   window.VoiceService = {
     isSpeechRecognitionSupported: () => speechRecognitionSupported,
     isSpeechSynthesisSupported: () => speechSynthesisSupported,
     startListening,
     stopListening,
     speak,
     onTranscript,
     onListeningChange,
     startObstacleAnnouncements,
   };