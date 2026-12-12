(() => {
  "use strict";

  const SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
  const CHARACTERISTIC_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8";
  const LEDS = 16;

  const navButtons = [...document.querySelectorAll(".nav-button")];
  const modeNav = document.querySelector(".mode-nav");
  const modeSections = [...document.querySelectorAll(".mode-section")];
  const strip1Div = document.getElementById("strip1");
  const strip2Div = document.getElementById("strip2");
  const connectionStatus = document.getElementById("connectionStatus");
  const connectionLight = document.getElementById("connectionLight");
  const operationStatus = document.getElementById("operationStatus");
  const supportMessage = document.getElementById("supportMessage");
  const connectButton = document.getElementById("connectButton");
  const stopAllButton = document.getElementById("stopAllBtn");
  const initAudioButton = document.getElementById("initAudioButton");
  const releaseAudioButton = document.getElementById("releaseAudioButton");
  const startMusicButton = document.getElementById("startMusicButton");
  const stopMusicButton = document.getElementById("stopMusicButton");
  const audioStatus = document.getElementById("audioStatus");
  const brightnessInput = document.getElementById("musicBrightness");
  const brightnessOutput = document.getElementById("musicBrightnessValue");
  const picks = [];

  let bleDevice = null;
  let bleChar = null;
  let connectionEpoch = 0;
  let writeChain = Promise.resolve();
  let effectGeneration = 0;
  let launchRequest = 0;
  let stopFlag = true;
  let audioCtx = null;
  let analyser = null;
  let dataArray = null;
  let source = null;
  let mediaStream = null;

  function setOperation(message, state = "ready") {
    operationStatus.textContent = message;
    operationStatus.dataset.state = state;
  }

  function setConnection(connected, message = connected ? "Подключено" : "Не подключено") {
    connectionStatus.textContent = message;
    connectionLight.classList.toggle("is-connected", connected);
    connectButton.textContent = connected ? "Переподключить" : "Подключиться";
  }

  function activateTab(button, moveFocus = false) {
    const targetId = button.dataset.target;
    navButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
    });
    modeSections.forEach((section) => {
      const active = section.id === targetId;
      section.hidden = !active;
      section.classList.toggle("is-active", active);
    });
    if (moveFocus) button.focus();
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function navigateTabs(event) {
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const currentIndex = navButtons.indexOf(event.currentTarget);
    let nextIndex = currentIndex;
    if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = navButtons.length - 1;
    else if (["ArrowDown", "ArrowRight"].includes(event.key)) nextIndex = (currentIndex + 1) % navButtons.length;
    else nextIndex = (currentIndex - 1 + navButtons.length) % navButtons.length;
    activateTab(navButtons[nextIndex], true);
  }

  navButtons.forEach((button) => {
    button.addEventListener("click", () => activateTab(button));
    button.addEventListener("keydown", navigateTabs);
  });

  const mobileNavigation = window.matchMedia("(max-width: 900px)");
  const updateNavigationOrientation = () => modeNav.setAttribute("aria-orientation", mobileNavigation.matches ? "horizontal" : "vertical");
  updateNavigationOrientation();
  mobileNavigation.addEventListener?.("change", updateNavigationOrientation);

  function createPickers() {
    for (let index = 0; index < LEDS; index += 1) {
      const wrapper = document.createElement("label");
      const number = document.createElement("span");
      const picker = document.createElement("input");
      const stripNumber = index < 8 ? 1 : 2;
      const ledNumber = index < 8 ? index + 1 : index - 7;
      wrapper.className = "led-picker";
      number.textContent = String(ledNumber).padStart(2, "0");
      picker.type = "color";
      picker.value = "#000000";
      picker.setAttribute("aria-label", `Лента ${stripNumber}, светодиод ${ledNumber}`);
      picker.addEventListener("input", () => frameSend([{ i: index, color: picker.value }]));
      wrapper.append(number, picker);
      picks.push(picker);
      (index < 8 ? strip1Div : strip2Div).appendChild(wrapper);
    }
  }

  function updatePickerRange(start, end, color) {
    for (let index = start; index < end; index += 1) picks[index].value = color;
  }

  async function connect() {
    if (!("bluetooth" in navigator)) {
      setConnection(false, "Bluetooth недоступен");
      setOperation("Этот браузер не поддерживает Web Bluetooth. Используйте совместимый Chromium-браузер по HTTPS.", "error");
      return;
    }

    connectButton.disabled = true;
    setConnection(false, "Выбор устройства…");
    let device;
    try {
      device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [SERVICE_UUID]
      });
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(SERVICE_UUID);
      const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);
      await characteristic.startNotifications();

      launchRequest += 1;
      cancelEffects(false);
      if (bleChar) bleChar.removeEventListener("characteristicvaluechanged", onNotify);
      if (bleDevice) bleDevice.removeEventListener("gattserverdisconnected", onDisconnected);
      if (bleDevice && bleDevice !== device && bleDevice.gatt?.connected) bleDevice.gatt.disconnect();
      bleDevice = device;
      bleChar = characteristic;
      connectionEpoch += 1;
      bleChar.addEventListener("characteristicvaluechanged", onNotify);
      bleDevice.addEventListener("gattserverdisconnected", onDisconnected);
      setConnection(true, device.name ? `Подключено: ${device.name}` : "Подключено");
      setOperation("Контроллер готов к командам.");
    } catch (error) {
      const cancelled = error?.name === "NotFoundError";
      if (device && device !== bleDevice && device.gatt?.connected) device.gatt.disconnect();
      setConnection(Boolean(bleChar));
      setOperation(cancelled ? "Выбор устройства отменён." : `Не удалось подключиться: ${error?.message || "неизвестная ошибка"}.`, cancelled ? "ready" : "error");
      if (!cancelled) console.error("BLE connection error", error);
    } finally {
      connectButton.disabled = false;
    }
  }

  function onDisconnected() {
    if (bleChar) bleChar.removeEventListener("characteristicvaluechanged", onNotify);
    bleChar = null;
    connectionEpoch += 1;
    setConnection(false, "Соединение потеряно");
    setOperation("Контроллер отключён. Подключитесь снова, чтобы продолжить.", "error");
    launchRequest += 1;
    cancelEffects(false);
  }

  function onNotify(event) {
    const view = event.target.value;
    if (!view || view.byteLength < LEDS * 3) {
      setOperation("Получен неполный кадр от контроллера.", "error");
      return;
    }
    for (let index = 0; index < LEDS; index += 1) {
      const red = view.getUint8(index * 3);
      const green = view.getUint8(index * 3 + 1);
      const blue = view.getUint8(index * 3 + 2);
      picks[index].value = `#${((1 << 24) | (red << 16) | (green << 8) | blue).toString(16).slice(1)}`;
    }
  }

  function hexToRgb(hex) {
    let normalized = String(hex).replace(/^#/, "");
    if (normalized.length === 3) normalized = normalized.split("").map((character) => character + character).join("");
    if (!/^[0-9a-f]{6}$/i.test(normalized)) return { r: 0, g: 0, b: 0 };
    const value = Number.parseInt(normalized, 16);
    return { r: value >> 16 & 255, g: value >> 8 & 255, b: value & 255 };
  }

  function makePacket(changes) {
    const packet = new Uint8Array(1 + changes.length * 4);
    packet[0] = changes.length;
    changes.forEach((change, index) => {
      const { r, g, b } = hexToRgb(change.color);
      packet[1 + index * 4] = change.i < 0 ? 0xff : change.i;
      packet[2 + index * 4] = r;
      packet[3 + index * 4] = g;
      packet[4 + index * 4] = b;
    });
    return packet;
  }

  function frameSend(changes) {
    if (!bleChar) {
      setOperation("Сначала подключите контроллер.", "error");
      return Promise.resolve(false);
    }
    const characteristic = bleChar;
    const epoch = connectionEpoch;
    // Preserve one controller frame per write, including 8/16-LED updates.
    const packet = makePacket(changes);
    const generation = effectGeneration;
    writeChain = writeChain.then(async () => {
      if (epoch !== connectionEpoch || characteristic !== bleChar || generation !== effectGeneration) return false;
      await characteristic.writeValue(packet);
      return true;
    }).catch((error) => {
      if (epoch !== connectionEpoch || generation !== effectGeneration) return false;
      launchRequest += 1;
      cancelEffects(false);
      setOperation(`Ошибка отправки: ${error?.message || "контроллер не отвечает"}.`, "error");
      console.error("BLE write error", error);
      return false;
    });
    return writeChain;
  }

  function quick(start, end, colorSourceId) {
    const color = document.getElementById(colorSourceId).value;
    updatePickerRange(start, end, color);
    const changes = [];
    for (let index = start; index < end; index += 1) changes.push({ i: index, color });
    return frameSend(changes);
  }

  function sleep(milliseconds) {
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  function cancelEffects(blackout = true) {
    stopFlag = true;
    effectGeneration += 1;
    if (blackout) {
      updatePickerRange(0, LEDS, "#000000");
      return bleChar ? frameSend([{ i: -1, color: "#000000" }]) : Promise.resolve(false);
    }
    return Promise.resolve();
  }

  function effectIsActive(token) {
    return !stopFlag && token === effectGeneration;
  }

  async function startAnimation(name) {
    const animationLabels = { blink: "Мигание", chase: "Бегущий огонь", rainbow: "Радуга" };
    if (!(name in animationLabels)) {
      setOperation("Неизвестный режим анимации.", "error");
      return;
    }
    if (!bleChar) {
      setOperation("Сначала подключите контроллер.", "error");
      return;
    }
    const request = ++launchRequest;
    await cancelEffects(true);
    if (request !== launchRequest) return;
    if (audioCtx?.state === "running") await audioCtx.suspend();
    if (request !== launchRequest) return;
    stopFlag = false;
    const token = ++effectGeneration;
    setOperation(`Анимация «${animationLabels[name]}» запущена.`);
    if (name === "blink") await blinkAll(20, token);
    else if (name === "chase") await chase(20, token);
    else if (name === "rainbow") await rainbow(20, token);
  }

  async function blinkAll(milliseconds, token = effectGeneration) {
    while (effectIsActive(token)) {
      await quick(0, LEDS, "colorAll");
      await sleep(milliseconds);
      if (!effectIsActive(token)) break;
      updatePickerRange(0, LEDS, "#000000");
      await frameSend([{ i: -1, color: "#000000" }]);
      await sleep(milliseconds);
    }
  }

  async function chase(milliseconds, token = effectGeneration) {
    while (effectIsActive(token)) {
      updatePickerRange(0, LEDS, "#000000");
      await frameSend([{ i: -1, color: "#000000" }]);
      for (let index = 0; index < LEDS && effectIsActive(token); index += 1) {
        picks[index].value = "#00ffff";
        await frameSend([{ i: index, color: "#00ffff" }]);
        await sleep(milliseconds);
        if (!effectIsActive(token)) break;
        picks[index].value = "#000000";
        await frameSend([{ i: index, color: "#000000" }]);
      }
    }
  }

  function wheel(position) {
    const inverted = 255 - position;
    if (inverted < 85) return { r: 255 - inverted * 3, g: 0, b: inverted * 3 };
    if (inverted < 170) {
      const shifted = inverted - 85;
      return { r: 0, g: shifted * 3, b: 255 - shifted * 3 };
    }
    const shifted = inverted - 170;
    return { r: shifted * 3, g: 255 - shifted * 3, b: 0 };
  }

  async function rainbow(milliseconds, token = effectGeneration) {
    while (effectIsActive(token)) {
      for (let offset = 0; offset < 256 && effectIsActive(token); offset += 8) {
        const changes = [];
        for (let index = 0; index < LEDS; index += 1) {
          const color = wheel((Math.floor(index * 256 / LEDS) + offset) & 255);
          const hex = `#${((1 << 24) | (color.r << 16) | (color.g << 8) | color.b).toString(16).slice(1)}`;
          picks[index].value = hex;
          changes.push({ i: index, color: hex });
        }
        await frameSend(changes);
        await sleep(milliseconds);
      }
    }
  }

  async function startStrobe() {
    if (!bleChar) {
      setOperation("Сначала подключите контроллер.", "error");
      return;
    }
    const color = document.getElementById("strobeColor").value;
    const frequencyInput = document.getElementById("strobeFreq");
    const pulseInput = document.getElementById("strobePulse");
    const frequency = Number.parseFloat(frequencyInput.value);
    const requestedPulse = Number.parseInt(pulseInput.value, 10);
    if (!frequencyInput.checkValidity() || !pulseInput.checkValidity() || !Number.isFinite(frequency) || !Number.isFinite(requestedPulse)) {
      setOperation("Проверьте частоту и длительность импульса.", "error");
      return;
    }

    const request = ++launchRequest;
    await cancelEffects(true);
    if (request !== launchRequest) return;
    if (audioCtx?.state === "running") await audioCtx.suspend();
    if (request !== launchRequest) return;
    stopFlag = false;
    const token = ++effectGeneration;
    const period = 1000 / frequency;
    const pulse = Math.min(requestedPulse, Math.max(10, period * 0.9));
    setOperation(`Стробоскоп запущен: ${frequency} Гц.`);

    while (effectIsActive(token)) {
      await frameSend([{ i: -1, color }]);
      await sleep(pulse);
      if (!effectIsActive(token)) break;
      await frameSend([{ i: -1, color: "#000000" }]);
      await sleep(Math.max(0, period - pulse));
    }
  }

  async function stopStrobe() {
    launchRequest += 1;
    if (await cancelEffects(true)) setOperation("Стробоскоп остановлен.");
  }

  async function initAudio() {
    if (!navigator.mediaDevices?.getUserMedia) {
      audioStatus.textContent = "Микрофон недоступен в этом браузере.";
      setOperation("Этот браузер не предоставляет доступ к микрофону.", "error");
      return;
    }
    if (mediaStream?.active && analyser) {
      audioStatus.textContent = "Доступ уже предоставлен.";
      return;
    }

    initAudioButton.disabled = true;
    audioStatus.textContent = "Ожидание разрешения…";
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContextClass();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source = audioCtx.createMediaStreamSource(mediaStream);
      source.connect(analyser);
      dataArray = new Uint8Array(analyser.frequencyBinCount);
      audioStatus.textContent = "Доступ предоставлен.";
      releaseAudioButton.disabled = false;
      setOperation("Микрофон готов. Запустите цветомузыку.");
    } catch (error) {
      mediaStream?.getTracks().forEach(track => track.stop());
      if (audioCtx && audioCtx.state !== "closed") await audioCtx.close();
      mediaStream = null;
      audioStatus.textContent = "Доступ не предоставлен.";
      setOperation(`Микрофон недоступен: ${error?.message || "разрешение отклонено"}.`, "error");
      console.error("Microphone initialization error", error);
    } finally {
      initAudioButton.disabled = false;
    }
  }

  async function startMusic() {
    if (!bleChar) {
      setOperation("Сначала подключите контроллер.", "error");
      return;
    }
    if (!audioCtx || !analyser || !dataArray || !mediaStream?.active) {
      setOperation("Сначала разрешите доступ к микрофону.", "error");
      return;
    }

    const request = ++launchRequest;
    await cancelEffects(true);
    if (request !== launchRequest) return;
    if (audioCtx.state === "suspended") await audioCtx.resume();
    if (request !== launchRequest) return;
    stopFlag = false;
    const token = ++effectGeneration;
    setOperation("Цветомузыка запущена.");

    while (effectIsActive(token)) {
      analyser.getByteTimeDomainData(dataArray);
      let total = 0;
      for (const sample of dataArray) total += Math.abs(sample - 128);
      const amplitude = total / dataArray.length / 128;
      const brightnessLimit = Number(brightnessInput.value) / 100;
      const brightness = Math.min(1, amplitude) * brightnessLimit;
      const baseColor = hexToRgb(document.getElementById("musicColor").value);
      const red = Math.round(baseColor.r * brightness);
      const green = Math.round(baseColor.g * brightness);
      const blue = Math.round(baseColor.b * brightness);
      const color = `#${((1 << 24) | (red << 16) | (green << 8) | blue).toString(16).slice(1)}`;
      updatePickerRange(0, LEDS, color);
      await frameSend([{ i: -1, color }]);
      await sleep(50);
    }
  }

  async function stopMusic() {
    launchRequest += 1;
    const stopped = await cancelEffects(true);
    if (audioCtx?.state === "running") await audioCtx.suspend();
    if (stopped || !bleChar) setOperation("Цветомузыка остановлена.");
  }

  async function releaseAudio() {
    mediaStream?.getTracks().forEach((track) => track.stop());
    if (source) source.disconnect();
    await stopMusic();
    if (audioCtx && audioCtx.state !== "closed") await audioCtx.close();
    source = null;
    mediaStream = null;
    analyser = null;
    dataArray = null;
    audioCtx = null;
    audioStatus.textContent = "Доступ отключён.";
    releaseAudioButton.disabled = true;
  }

  async function stopAll() {
    launchRequest += 1;
    const stopped = await cancelEffects(true);
    if (audioCtx?.state === "running") await audioCtx.suspend();
    if (stopped) setOperation("Режимы остановлены. Команда выключения отправлена.");
    else if (!bleChar) setOperation("Контроллер не подключён.");
  }

  createPickers();
  document.querySelectorAll("[data-quick-start]").forEach((button) => {
    button.addEventListener("click", () => quick(Number(button.dataset.quickStart), Number(button.dataset.quickEnd), button.dataset.colorSource));
  });
  document.querySelectorAll("[data-animation]").forEach((button) => {
    button.addEventListener("click", () => startAnimation(button.dataset.animation));
  });
  connectButton.addEventListener("click", connect);
  stopAllButton.addEventListener("click", stopAll);
  document.getElementById("startStrobeButton").addEventListener("click", startStrobe);
  document.getElementById("stopStrobeButton").addEventListener("click", stopStrobe);
  initAudioButton.addEventListener("click", initAudio);
  releaseAudioButton.addEventListener("click", releaseAudio);
  startMusicButton.addEventListener("click", startMusic);
  stopMusicButton.addEventListener("click", stopMusic);
  brightnessInput.addEventListener("input", () => { brightnessOutput.value = `${brightnessInput.value}%`; });

  if (!("bluetooth" in navigator)) {
    supportMessage.textContent = "Web Bluetooth недоступен. Откройте страницу по HTTPS в совместимом Chromium-браузере.";
    connectButton.disabled = true;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    initAudioButton.disabled = true;
    audioStatus.textContent = "Микрофон недоступен в этом браузере.";
  }

  window.addEventListener("pagehide", () => {
    launchRequest += 1;
    stopFlag = true;
    effectGeneration += 1;
    mediaStream?.getTracks().forEach((track) => track.stop());
  });

})();
