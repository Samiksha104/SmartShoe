// js/voice-page.js
// Page controller for voice.html.
// Wires DOM elements to VoiceService — contains no speech API
// calls itself and no sensor/BLE logic of its own.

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
  
  function setMicListeningState(isListening) {
    const micButton = document.getElementById('mic-button');
    const statusLabel = document.getElementById('mic-status-label');
    if (!micButton || !statusLabel) return;
  
    micButton.classList.toggle('mic-listening', isListening);
    statusLabel.textContent = isListening
      ? 'Listening...'
      : 'Tap the microphone to speak';
  }
  
  function renderTranscript(text) {
    const el = document.getElementById('transcript-text');
    if (el) el.textContent = `"${text}"`;
  }
  
  function renderResponse(text) {
    const el = document.getElementById('response-text');
    if (el) el.textContent = text;
  }
  
  function initVoicePage() {
    const micButton = document.getElementById('mic-button');
    const supportWarning = document.getElementById('voice-support-warning');
  
    if (!window.VoiceService || !window.VoiceService.isSpeechRecognitionSupported()) {
      if (supportWarning) supportWarning.hidden = false;
      if (micButton) {
        micButton.disabled = true;
        micButton.setAttribute('aria-disabled', 'true');
      }
      const statusLabel = document.getElementById('mic-status-label');
      if (statusLabel) statusLabel.textContent = 'Voice input unavailable';
    } else {
      micButton.addEventListener('click', () => {
        window.VoiceService.startListening();
      });
  
      window.VoiceService.onListeningChange(setMicListeningState);
      window.VoiceService.onTranscript((transcript) => {
        renderTranscript(transcript);
      });
    }
  
    // Watch speechSynthesis for what SmartShoe is currently saying,
    // so the on-screen "SMARTSHOE:" line stays in sync with audio.
    if (window.VoiceService && window.VoiceService.isSpeechSynthesisSupported()) {
      const originalSpeak = window.VoiceService.speak;
      window.VoiceService.speak = (text) => {
        renderResponse(text);
        originalSpeak(text);
      };
    }
  
    // Bluetooth badge (same pattern as dashboard.js)
    const isConnected =
      window.BluetoothService &&
      typeof window.BluetoothService.isConnected === 'function' &&
      window.BluetoothService.isConnected();
    setBadge(isConnected);
  
    if (window.BluetoothService) {
      window.BluetoothService.onConnectionChange(({ connected }) => setBadge(connected));
    }
  
    // Sensor data must be flowing for command answers + obstacle
    // announcements to work, whether from Demo Mode or a real device.
    if (window.SensorService && !isConnected) {
      window.SensorService.startDemoGenerator();
    }
  
    if (window.VoiceService) {
      window.VoiceService.startObstacleAnnouncements();
    }
  }
  
  document.addEventListener('DOMContentLoaded', initVoicePage);