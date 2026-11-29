/**
 * SmartShoe — app.js
 *
 * Entry point for the SmartShoe web application.
 * Responsibilities:
 *   - Read and apply user settings from localStorage
 *   - Detect Bluetooth availability and set initial mode
 *   - Control the Device Status modal on the landing page
 *   - Expose a shared AppState object for all other pages
 *
 * Architecture note:
 *   All pages load this file. Page-specific logic lives in
 *   separate JS files (bluetooth.js, sensors.js, etc.) which
 *   are loaded only on the pages that need them.
 */

'use strict';

/* ═══════════════════════════════════════════════════════════
   APP STATE
   Single source of truth for global application state.
   Other JS files read from and write to this object.
═══════════════════════════════════════════════════════════ */
const AppState = {
  /** 'demo' | 'real' — controls data source */
  mode: 'demo',

  /** true only when a real BLE connection is active */
  isConnected: false,

  /** Latest sensor data snapshot */
  sensors: {
    front:   null,
    left:    null,
    right:   null,
    down:    null,
    battery: null,
  },

  /** User settings — loaded from localStorage on init */
  settings: {
    voiceEnabled:       true,
    speechRate:         1.0,
    voiceVolume:        1.0,
    frontAlertDist:     50,   // cm — warning threshold
    frontDangerDist:    20,   // cm — danger threshold
    sideAlertDist:      30,   // cm — side warning
    sideDangerDist:     20,   // cm — side danger
    groundThreshold:    15,   // cm — drop warning
    largeText:          false,
    highContrast:       false,
    voiceFirstMode:     false,
    notificationsOn:    false,
  },

  /** Timestamp of the last sensor data update */
  lastUpdated: null,
};


/* ═══════════════════════════════════════════════════════════
   SETTINGS PERSISTENCE
═══════════════════════════════════════════════════════════ */

/**
 * Load saved settings from localStorage and merge into AppState.
 * Falls back gracefully if localStorage is unavailable.
 */
function loadSettings() {
  try {
    const saved = localStorage.getItem('smartshoe_settings');
    if (saved) {
      const parsed = JSON.parse(saved);
      Object.assign(AppState.settings, parsed);
    }

    // Also restore the last-used mode
    const savedMode = localStorage.getItem('smartshoe_mode');
    if (savedMode === 'real' || savedMode === 'demo') {
      AppState.mode = savedMode;
    }
  } catch (err) {
    console.warn('[SmartShoe] Could not load settings from localStorage:', err);
  }
}

/**
 * Save current AppState.settings to localStorage.
 * Called any time a setting changes.
 */
function saveSettings() {
  try {
    localStorage.setItem('smartshoe_settings', JSON.stringify(AppState.settings));
    localStorage.setItem('smartshoe_mode', AppState.mode);
  } catch (err) {
    console.warn('[SmartShoe] Could not save settings to localStorage:', err);
  }
}


/* ═══════════════════════════════════════════════════════════
   ACCESSIBILITY — apply settings to the DOM
═══════════════════════════════════════════════════════════ */

/**
 * Apply accessibility settings (large text, high contrast)
 * to the document body. Called on page load and whenever
 * settings change.
 */
function applyAccessibilitySettings() {
  const { largeText, highContrast } = AppState.settings;
  document.body.classList.toggle('large-text',    largeText);
  document.body.classList.toggle('high-contrast', highContrast);
}


/* ═══════════════════════════════════════════════════════════
   BLUETOOTH DETECTION
═══════════════════════════════════════════════════════════ */

/**
 * Check whether the Web Bluetooth API is available in this browser.
 * Returns true/false — does NOT attempt a connection.
 */
function isBluetoothAvailable() {
  return typeof navigator.bluetooth !== 'undefined';
}

/**
 * Update the connection badge shown in the top bar.
 * Called whenever mode or connection state changes.
 *
 * @param {'demo'|'connected'|'disconnected'} state
 */
function updateConnectionBadge(state) {
  const badge = document.getElementById('connection-badge');
  if (!badge) return;

  // Remove all state classes
  badge.classList.remove('badge--demo', 'badge--connected', 'badge--disconnected');

  switch (state) {
    case 'connected':
      badge.textContent = 'SmartShoe Connected';
      badge.classList.add('badge--connected');
      break;
    case 'disconnected':
      badge.textContent = 'Disconnected';
      badge.classList.add('badge--disconnected');
      break;
    case 'demo':
    default:
      badge.textContent = 'Demo Mode';
      badge.classList.add('badge--demo');
      break;
  }
}


/* ═══════════════════════════════════════════════════════════
   DEVICE STATUS MODAL (Landing page only)
═══════════════════════════════════════════════════════════ */

/**
 * Populate and open the Device Status modal.
 * Fills in real-time status values before showing.
 */
function openDeviceModal() {
  const modal       = document.getElementById('device-modal');
  const modeEl      = document.getElementById('modal-mode');
  const btEl        = document.getElementById('modal-bt');
  const espEl       = document.getElementById('modal-esp');
  const batteryEl   = document.getElementById('modal-battery');
  const noteEl      = document.getElementById('modal-note');

  if (!modal) return;

  // Populate mode badge
  if (modeEl) {
    modeEl.className = 'status-row__value badge';
    if (AppState.isConnected) {
      modeEl.textContent = 'Real Device';
      modeEl.classList.add('badge--connected');
    } else {
      modeEl.textContent = 'Demo Mode';
      modeEl.classList.add('badge--demo');
    }
  }

  // Bluetooth API availability
  if (btEl) {
    btEl.textContent = isBluetoothAvailable()
      ? 'Available in this browser'
      : 'Not available (use Chrome or Edge)';
    btEl.style.color = isBluetoothAvailable()
      ? 'var(--clr-accent)'
      : 'var(--clr-warning)';
  }

  // ESP32 connection state
  if (espEl) {
    espEl.textContent = AppState.isConnected ? 'Connected' : 'Not Connected';
    espEl.style.color = AppState.isConnected
      ? 'var(--clr-accent)'
      : 'var(--clr-text-muted)';
  }

  // Battery — only available if connected with real data
  if (batteryEl) {
    batteryEl.textContent = AppState.sensors.battery !== null
      ? `${AppState.sensors.battery}%`
      : '—';
  }

  // Contextual note
  if (noteEl) {
    if (!isBluetoothAvailable()) {
      noteEl.textContent =
        'Web Bluetooth is not supported in this browser. Use Google Chrome or Microsoft Edge to connect a real device. Running in Demo Mode.';
    } else if (AppState.isConnected) {
      noteEl.textContent = 'SmartShoe ESP32 is connected and sending live sensor data.';
      noteEl.style.borderLeftColor = 'var(--clr-accent)';
    } else {
      noteEl.textContent =
        'Running in Demo Mode. Tap "Scan for Device" to search for your SmartShoe ESP32 over Bluetooth.';
    }
  }

  // Show the modal
  modal.removeAttribute('hidden');
  modal.setAttribute('aria-hidden', 'false');

  // Focus the close button for keyboard users
  const closeBtn = document.getElementById('btn-close-modal');
  if (closeBtn) closeBtn.focus();
}

/**
 * Close the Device Status modal.
 */
function closeDeviceModal() {
  const modal = document.getElementById('device-modal');
  if (!modal) return;
  modal.setAttribute('hidden', '');
  modal.setAttribute('aria-hidden', 'true');

  // Return focus to the button that opened it
  const triggerBtn = document.getElementById('btn-device-status');
  if (triggerBtn) triggerBtn.focus();
}

/**
 * Wire up modal open/close events on the landing page.
 */
function initDeviceModal() {
  const openBtn    = document.getElementById('btn-device-status');
  const closeBtn   = document.getElementById('btn-close-modal');
  const backdrop   = document.getElementById('modal-backdrop');
  const scanBtn    = document.getElementById('btn-scan');

  if (openBtn)  openBtn.addEventListener('click', openDeviceModal);
  if (closeBtn) closeBtn.addEventListener('click', closeDeviceModal);

  // Close on backdrop click
  if (backdrop) backdrop.addEventListener('click', closeDeviceModal);

  // Close on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('device-modal');
      if (modal && !modal.hasAttribute('hidden')) closeDeviceModal();
    }
  });

  // Scan button — hands off to bluetooth.js if available
  if (scanBtn) {
    scanBtn.addEventListener('click', () => {
      if (isBluetoothAvailable()) {
        // bluetooth.js will be loaded on pages that need it.
        // Here we just give clear feedback about the handoff.
        if (typeof scanForDevice === 'function') {
          // bluetooth.js is loaded — delegate
          scanForDevice();
        } else {
          // bluetooth.js not loaded yet — inform user
          showScanFeedback(
            'Bluetooth scanning is available on the Dashboard page. ' +
            'Please navigate there to connect your device.'
          );
        }
      } else {
        showScanFeedback(
          'Web Bluetooth is not supported in this browser. ' +
          'Please use Google Chrome or Microsoft Edge on Android or desktop.'
        );
      }
    });
  }
}

/**
 * Show feedback text inside the modal note area.
 * @param {string} message
 */
function showScanFeedback(message) {
  const noteEl = document.getElementById('modal-note');
  if (noteEl) {
    noteEl.textContent = message;
  }
}


/* ═══════════════════════════════════════════════════════════
   INITIALISATION
   Runs on every page that loads app.js.
═══════════════════════════════════════════════════════════ */

/**
 * Main init function — called when the DOM is ready.
 */
function initApp() {
  // 1. Load saved settings
  loadSettings();

  // 2. Apply accessibility classes
  applyAccessibilitySettings();

  // 3. Set initial connection badge
  const badgeState = AppState.isConnected
    ? 'connected'
    : AppState.mode === 'demo'
    ? 'demo'
    : 'disconnected';
  updateConnectionBadge(badgeState);

  // 4. Wire up landing-page modal (only present on index.html)
  if (document.getElementById('device-modal')) {
    initDeviceModal();
  }

  // 5. Highlight the active bottom-nav item based on current URL
  highlightActiveNavItem();

  console.log(
    `[SmartShoe] App initialised. Mode: ${AppState.mode}. ` +
    `Bluetooth: ${isBluetoothAvailable() ? 'available' : 'unavailable'}.`
  );
}

/**
 * Mark the correct bottom-nav item as active based on the current page URL.
 */
function highlightActiveNavItem() {
  const currentFile = window.location.pathname.split('/').pop() || 'index.html';
  const navItems = document.querySelectorAll('.bottom-nav__item');

  navItems.forEach((item) => {
    const href = item.getAttribute('href') || '';
    const isActive = href === currentFile ||
      (currentFile === '' && href === 'index.html');

    item.classList.toggle('bottom-nav__item--active', isActive);

    if (isActive) {
      item.setAttribute('aria-current', 'page');
    } else {
      item.removeAttribute('aria-current');
    }
  });
}


/* ═══════════════════════════════════════════════════════════
   EXPORTS FOR OTHER JS MODULES
   Since we're using plain JS (no bundler), we attach helpers
   to the window object so other scripts can access them.
═══════════════════════════════════════════════════════════ */
window.SmartShoe = {
  AppState,
  updateConnectionBadge,
  saveSettings,
  loadSettings,
  applyAccessibilitySettings,
  isBluetoothAvailable,
};


/* ═══════════════════════════════════════════════════════════
   BOOT
═══════════════════════════════════════════════════════════ */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  // DOM already ready (script loaded with defer or at bottom of body)
  initApp();
}