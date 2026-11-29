// js/sensors.js
// Sensor Service — the single source of truth for sensor data.
// UI code must ONLY talk to this file. It never knows whether data
// came from the demo generator or (later) bluetooth.js.

const SENSOR_CONFIG = {
    demoUpdateIntervalMs: 1000,
    scenarioDurationMs: 4000,
    scenarios: ['clear', 'frontApproach', 'leftObstacle', 'rightObstacle', 'groundDrop']
  };
  
  let currentSensorData = {
    front: 120,
    left: 120,
    right: 120,
    down: 40,
    battery: 84,
    timestamp: Date.now()
  };
  
  let subscribers = [];
  let demoIntervalId = null;
  let scenarioIntervalId = null;
  let currentScenario = 'clear';
  let scenarioTick = 0;
  
  /** Returns a snapshot of the latest sensor reading. */
  function getSensorData() {
    return { ...currentSensorData };
  }
  
  /** Push a new reading into the app. Called by the demo generator now,
   *  and later by bluetooth.js when real ESP32 data arrives. */
  function updateSensorData(data) {
    if (!data || typeof data !== 'object') return; // never crash on bad data
  
    currentSensorData = {
      front: clampNumber(data.front, currentSensorData.front),
      left: clampNumber(data.left, currentSensorData.left),
      right: clampNumber(data.right, currentSensorData.right),
      down: clampNumber(data.down, currentSensorData.down),
      battery: clampNumber(data.battery, currentSensorData.battery, 0, 100),
      timestamp: Date.now()
    };
  
    subscribers.forEach((callback) => {
      try {
        callback(getSensorData());
      } catch (err) {
        console.error('SensorService subscriber threw an error:', err);
      }
    });
  }
  
  /** UI pages call this to get live updates. Returns an unsubscribe function. */
  function subscribeToSensorUpdates(callback) {
    if (typeof callback !== 'function') return () => {};
    subscribers.push(callback);
    callback(getSensorData()); // send current value immediately
    return () => {
      subscribers = subscribers.filter((cb) => cb !== callback);
    };
  }
  
  function clampNumber(value, fallback, min = 0, max = 500) {
    const num = Number(value);
    if (Number.isNaN(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  }
  
  /* ---------------------------------------------------------
     DEMO GENERATOR
     Only active in Demo Mode. Simulates realistic scenarios so
     the app is demonstrable without an ESP32 connected.
  --------------------------------------------------------- */
  
  function startDemoGenerator() {
    stopDemoGenerator();
    scenarioTick = 0;
    currentScenario = randomScenario();
  
    demoIntervalId = setInterval(() => {
      updateSensorData(generateDemoReading());
    }, SENSOR_CONFIG.demoUpdateIntervalMs);
  
    scenarioIntervalId = setInterval(() => {
      currentScenario = randomScenario();
      scenarioTick = 0;
    }, SENSOR_CONFIG.scenarioDurationMs);
  }
  
  function stopDemoGenerator() {
    if (demoIntervalId) clearInterval(demoIntervalId);
    if (scenarioIntervalId) clearInterval(scenarioIntervalId);
    demoIntervalId = null;
    scenarioIntervalId = null;
  }
  
  function randomScenario() {
    const list = SENSOR_CONFIG.scenarios;
    return list[Math.floor(Math.random() * list.length)];
  }
  
  function generateDemoReading() {
    scenarioTick += 1;
    const jitter = () => Math.floor(Math.random() * 6) - 3; // +/-3cm noise
    const base = { front: 120, left: 120, right: 120, down: 40 };
  
    switch (currentScenario) {
      case 'frontApproach':
        base.front = Math.max(8, 120 - scenarioTick * 18);
        break;
      case 'leftObstacle':
        base.left = Math.max(8, 90 - scenarioTick * 15);
        break;
      case 'rightObstacle':
        base.right = Math.max(8, 90 - scenarioTick * 15);
        break;
      case 'groundDrop':
        base.down = scenarioTick % 3 === 0 ? 3 : 40;
        break;
      case 'clear':
      default:
        break;
    }
  
    return {
      front: base.front + jitter(),
      left: base.left + jitter(),
      right: base.right + jitter(),
      down: Math.max(0, base.down + Math.floor(Math.random() * 3)),
      battery: Math.max(0, currentSensorData.battery - (Math.random() < 0.05 ? 1 : 0))
    };
  }
  
  // Exposed globally so any page can use it without a bundler.
  window.SensorService = {
    getSensorData,
    updateSensorData,
    subscribeToSensorUpdates,
    startDemoGenerator,
    stopDemoGenerator
  };