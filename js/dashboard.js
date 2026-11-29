// js/dashboard.js
// Page controller for dashboard.html.
// Contains no data-generation logic — that stays in sensors.js.
// Contains no BLE logic — that stays in bluetooth.js.

const THRESHOLDS = {
    dangerCm: 20,
    warningCm: 50,
    groundDangerCm: 10
  };

  function classifyDistance(cm) {
    if (cm <= THRESHOLDS.dangerCm) return 'danger';
    if (cm <= THRESHOLDS.warningCm) return 'warning';
    return 'safe';
  }

  function classifyGround(cm) {
    return cm <= THRESHOLDS.groundDangerCm ? 'danger' : 'safe';
  }

  function overallStatus(data) {
    const states = [
      classifyDistance(data.front),
      classifyDistance(data.left),
      classifyDistance(data.right),
      classifyGround(data.down)
    ];
    if (states.includes('danger')) return 'danger';
    if (states.includes('warning')) return 'warning';
    return 'safe';
  }

  function formatTime(ts) {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  function renderSensorCard(cardId, valueCm, state) {
    const card = document.getElementById(cardId);
    if (!card) return;
    card.querySelector('.sensor-value').textContent = `${Math.round(valueCm)} cm`;
    card.querySelector('.sensor-state-label').textContent = state.toUpperCase();
    card.classList.remove('state-safe', 'state-warning', 'state-danger');
    card.classList.add(`state-${state}`);
  }

  function renderDashboard(data) {
    renderSensorCard('sensor-front', data.front, classifyDistance(data.front));
    renderSensorCard('sensor-left', data.left, classifyDistance(data.left));
    renderSensorCard('sensor-right', data.right, classifyDistance(data.right));
    renderSensorCard('sensor-ground', data.down, classifyGround(data.down));

    document.getElementById('battery-value').textContent = `${Math.round(data.battery)}%`;
    document.getElementById('last-updated').textContent =
      `Last updated: ${formatTime(data.timestamp)}`;

    const status = overallStatus(data);
    const statusEl = document.getElementById('environment-status');
    statusEl.textContent = status.toUpperCase();
    statusEl.classList.remove('state-safe', 'state-warning', 'state-danger');
    statusEl.classList.add(`state-${status}`);
  }

  /* ---------------------------------------------------------
     CONNECTION BADGE + CONTROL
     Reflects REAL Bluetooth state only. Never assumes connected.
  --------------------------------------------------------- */

  function setBadge(isConnected) {
    const badge = document.getElementById('connection-badge');
    if (!badge) return;
    if (isConnected) {
      badge.textContent = 'SmartShoe Connected';
      badge.classList.remove('badge-demo');
      badge.classList.add('badge-connected');
    } else {
      badge.textContent = 'Demo Mode';
      badge.classList.remove('badge-connected');
      badge.classList.add('badge-demo');
    }
  }

  function setConnectButtonState(isConnected, isSupported) {
    const btn = document.getElementById('connect-device-btn');
    if (!btn) return;

    if (!isSupported) {
      btn.textContent = 'Bluetooth Not Supported';
      btn.disabled = true;
      return;
    }

    btn.disabled = false;
    btn.textContent = isConnected ? 'Disconnect Device' : 'Connect Device';
  }

  async function handleConnectButtonClick() {
    const btn = document.getElementById('connect-device-btn');

    if (!window.BluetoothService || !window.BluetoothService.isBluetoothSupported()) {
      alert('Web Bluetooth is not supported in this browser. Staying in Demo Mode.');
      return;
    }

    if (window.BluetoothService.isConnected()) {
      window.BluetoothService.disconnectDevice();
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Scanning...';

    try {
      await window.BluetoothService.scanForDevice(); // must run inside this click handler
      btn.textContent = 'Connecting...';
      await window.BluetoothService.connectToDevice();
      // Once connected, we stop generating fake demo data so real
      // readings from the ESP32 aren't overwritten.
      if (window.SensorService) {
        window.SensorService.stopDemoGenerator();
      }
    } catch (err) {
      console.error('Bluetooth connection failed:', err);
      alert(err.message);
      setConnectButtonState(false, true);
    }
  }

  function initConnectionUI() {
    const isSupported =
      window.BluetoothService && window.BluetoothService.isBluetoothSupported();

    setConnectButtonState(false, isSupported);
    setBadge(false);

    const btn = document.getElementById('connect-device-btn');
    if (btn) {
      btn.addEventListener('click', handleConnectButtonClick);
    }

    if (window.BluetoothService) {
      window.BluetoothService.onConnectionChange(({ connected, reason }) => {
        setBadge(connected);
        setConnectButtonState(connected, isSupported);

        // If the real device drops out, fall back to Demo Mode
        // automatically so the app never sits there frozen/dark.
        if (!connected && window.SensorService) {
          window.SensorService.startDemoGenerator();
        }

        if (reason) {
          console.info('Bluetooth status:', reason);
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initConnectionUI();

    if (window.SensorService) {
      window.SensorService.startDemoGenerator();
      window.SensorService.subscribeToSensorUpdates(renderDashboard);
    } else {
      console.error('SensorService not found — check script order in dashboard.html.');
    }
  });