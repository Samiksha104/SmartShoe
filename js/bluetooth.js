/**
 * bluetooth.js
 * ------------------------------------------------------------
 * REAL DEVICE MODE — Web Bluetooth communication layer.
 *
 * This module is the ONLY place that talks to the physical
 * ESP32 SmartShoe device. It never fakes a connection state.
 *
 * Responsibilities:
 *   - Check Web Bluetooth support
 *   - Scan for the SmartShoe ESP32 device
 *   - Connect / disconnect (GATT)
 *   - Subscribe to sensor notifications (BLE characteristic)
 *   - Parse incoming JSON safely
 *   - Forward valid sensor data to sensors.js (updateSensorData)
 *
 * This file does NOT touch the DOM. UI code should read
 * connection state through isConnected() / the exposed events,
 * not by assuming anything succeeded.
 * ------------------------------------------------------------
 */

/* ============================================================
   CONFIGURATION — replace these with your real ESP32 UUIDs.
   Keep them here, at the top, so they are easy to swap later.
   ============================================================ */
   const BLE_SERVICE_UUID = "0000ffe0-0000-1000-8000-00805f9b34fb";        // TODO: replace with real service UUID
   const BLE_CHARACTERISTIC_UUID = "0000ffe1-0000-1000-8000-00805f9b34fb"; // TODO: replace with real characteristic UUID
   
   // Optional: filter by device name to make scanning easier.
   // If you don't know the exact name yet, set NAME_PREFIX to "" and
   // rely on acceptAllDevices below (requires the service UUID in
   // optionalServices so it can still be read after connecting).
   const DEVICE_NAME_PREFIX = "SmartShoe";
   
   /* ============================================================
      INTERNAL STATE
      ============================================================ */
   let bleDevice = null;
   let bleServer = null;
   let bleCharacteristic = null;
   let connected = false;
   
   // Listeners notified whenever connection state changes.
   // Each callback receives: { connected: boolean, reason?: string }
   const connectionListeners = [];
   
   /* ============================================================
      SUPPORT CHECK
      ============================================================ */
   
   /**
    * Returns true only if the browser actually implements the
    * Web Bluetooth API. Never assume support.
    */
   function isBluetoothSupported() {
       return typeof navigator !== "undefined" && !!navigator.bluetooth;
   }
   
   /* ============================================================
      CONNECTION STATE HELPERS
      ============================================================ */
   
   /**
    * Returns the CURRENT real connection state.
    * This must never be hardcoded to true.
    */
   function isConnected() {
       return connected === true && bleDevice !== null && bleDevice.gatt && bleDevice.gatt.connected;
   }
   
   /**
    * Register a callback for connection state changes.
    * UI code (e.g. dashboard, settings) uses this instead of
    * polling, so it always reflects reality.
    */
   function onConnectionChange(callback) {
       if (typeof callback === "function") {
           connectionListeners.push(callback);
       }
   }
   
   function emitConnectionChange(isNowConnected, reason) {
       connected = isNowConnected;
       connectionListeners.forEach((cb) => {
           try {
               cb({ connected: isNowConnected, reason: reason || null });
           } catch (err) {
               console.error("bluetooth.js: listener error", err);
           }
       });
   }
   
   /* ============================================================
      SCAN + CONNECT
      ============================================================ */
   
   /**
    * Opens the browser's native Bluetooth device chooser.
    * Resolves with the picked device, or rejects if the user
    * cancels, denies permission, or Bluetooth is unsupported.
    *
    * IMPORTANT: This must be called from a real user gesture
    * (e.g. a button click), or the browser will reject it.
    */
   async function scanForDevice() {
       if (!isBluetoothSupported()) {
           throw new Error("Web Bluetooth is not supported in this browser.");
       }
   
       try {
           const device = await navigator.bluetooth.requestDevice({
               filters: DEVICE_NAME_PREFIX
                   ? [{ namePrefix: DEVICE_NAME_PREFIX }]
                   : undefined,
               acceptAllDevices: DEVICE_NAME_PREFIX ? false : true,
               optionalServices: [BLE_SERVICE_UUID],
           });
   
           bleDevice = device;
   
           // If the OS/user disconnects the device externally
           // (out of range, powered off, etc.), reflect that honestly.
           bleDevice.addEventListener("gattserverdisconnected", () => {
               bleCharacteristic = null;
               bleServer = null;
               emitConnectionChange(false, "Device disconnected");
           });
   
           return device;
       } catch (err) {
           // User cancelled the chooser, or no device found.
           throw new Error("Bluetooth scan failed or was cancelled: " + err.message);
       }
   }
   
   /**
    * Connects to the GATT server, resolves the service and
    * characteristic, and starts listening for notifications.
    *
    * Requires scanForDevice() to have been called first (or a
    * previously selected device to still be available).
    */
   async function connectToDevice() {
       if (!isBluetoothSupported()) {
           throw new Error("Web Bluetooth is not supported in this browser.");
       }
       if (!bleDevice) {
           throw new Error("No device selected. Call scanForDevice() first.");
       }
   
       try {
           bleServer = await bleDevice.gatt.connect();
           const service = await bleServer.getPrimaryService(BLE_SERVICE_UUID);
           bleCharacteristic = await service.getCharacteristic(BLE_CHARACTERISTIC_UUID);
   
           await subscribeToSensorData();
   
           emitConnectionChange(true);
           return true;
       } catch (err) {
           bleCharacteristic = null;
           bleServer = null;
           emitConnectionChange(false, "Connection failed");
           throw new Error("Failed to connect to SmartShoe: " + err.message);
       }
   }
   
   /**
    * Cleanly disconnects from the GATT server.
    */
   function disconnectDevice() {
       if (bleDevice && bleDevice.gatt && bleDevice.gatt.connected) {
           bleDevice.gatt.disconnect();
       }
       bleCharacteristic = null;
       bleServer = null;
       emitConnectionChange(false, "Disconnected by user");
   }
   
   /* ============================================================
      SENSOR DATA SUBSCRIPTION
      ============================================================ */
   
   /**
    * Starts listening for BLE characteristic notifications and
    * forwards parsed sensor data to sensors.js.
    */
   async function subscribeToSensorData() {
       if (!bleCharacteristic) {
           throw new Error("No characteristic available. Connect first.");
       }
   
       await bleCharacteristic.startNotifications();
   
       bleCharacteristic.addEventListener("characteristicvaluechanged", (event) => {
           handleIncomingValue(event.target.value);
       });
   }
   
   /**
    * Parses a raw DataView from the BLE characteristic into JSON
    * and safely forwards valid readings to sensors.js.
    *
    * Malformed data is logged and ignored — it must never crash
    * the app.
    */
   function handleIncomingValue(dataView) {
       try {
           const decoder = new TextDecoder("utf-8");
           const raw = decoder.decode(dataView);
           const data = JSON.parse(raw);
   
           if (!isValidSensorPayload(data)) {
               console.warn("bluetooth.js: received malformed sensor payload", raw);
               return;
           }
   
           // Hand off to the sensor service. UI layers only ever
           // read from sensors.js, never from this file directly.
           if (typeof window.SensorService !== "undefined") {
               window.SensorService.updateSensorData(data);
           }
       } catch (err) {
           console.error("bluetooth.js: failed to parse incoming BLE data", err);
       }
   }
   
   /**
    * Basic shape validation for the expected sensor JSON:
    * { front, left, right, down, battery }
    */
   function isValidSensorPayload(data) {
       if (!data || typeof data !== "object") return false;
       const requiredKeys = ["front", "left", "right", "down", "battery"];
       return requiredKeys.every((key) => typeof data[key] === "number" && !Number.isNaN(data[key]));
   }
   
   /* ============================================================
      PUBLIC API
      ============================================================ */
   window.BluetoothService = {
       isBluetoothSupported,
       isConnected,
       scanForDevice,
       connectToDevice,
       disconnectDevice,
       subscribeToSensorData,
       onConnectionChange,
   };