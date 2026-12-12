(() => {
  "use strict";

  const canvasHost = document.getElementById("clockCanvas");
  const coefficientInput = document.getElementById("einsteinFirsov");
  const pinTimeInput = document.getElementById("pinTimeInput");
  const setPinButton = document.getElementById("setPinButton");
  const startButton = document.getElementById("startButton");
  const arrivalButton = document.getElementById("arrivalButton");
  const systemMessage = document.getElementById("systemMessage");
  const baseArrival = document.getElementById("baseArrival");
  const curvatureValue = document.getElementById("curvatureValue");
  const distortionValue = document.getElementById("distortionValue");
  const projectedArrival = document.getElementById("projectedArrival");

  function setMessage(message, state = "ready") {
    systemMessage.textContent = message;
    systemMessage.dataset.state = state;
  }

  if (!window.THREE) {
    setMessage("Не удалось загрузить графический модуль Three.js. Обновите страницу или проверьте подключение к сети.", "error");
    canvasHost.classList.add("is-unavailable");
    return;
  }

  const { THREE } = window;
  const FULL_CIRCLE = Math.PI * 2;
  const CLOCK_RADIUS = 4.25;
  const TICK_COUNT = 144;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "default" });
  } catch (error) {
    setMessage("WebGL недоступен. Включите аппаратное ускорение браузера или откройте страницу на другом устройстве.", "error");
    canvasHost.classList.add("is-unavailable");
    console.error("WebGL initialization error", error);
    return;
  }
  const dialGroup = new THREE.Group();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clockPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  // Share one GPU draw call across all 144 dial marks.
  const ticks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 0.025),
    new THREE.MeshBasicMaterial(),
    TICK_COUNT
  );
  const tick = new THREE.Object3D();
  const labelData = [];

  let aPinClock = null;
  let baseSetMinutes = null;
  let simulationCoefficient = 1;
  let simulationStarted = false;
  let pinSetTime = null;
  let redPin = null;
  let resizeObserver = null;
  let intersectionObserver = null;
  let stageVisible = true;
  let animationTimer = null;
  let animationScheduled = false;
  let renderGeneration = 0;

  renderer.setClearColor(0x06090a, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.domElement.setAttribute("aria-hidden", "true");
  canvasHost.appendChild(renderer.domElement);
  scene.add(dialGroup);

  function mod(value, divisor) {
    return ((value % divisor) + divisor) % divisor;
  }

  function formatTime(totalMinutes) {
    const roundedTotal = mod(Math.round(totalMinutes), 720);
    let hours = Math.floor(roundedTotal / 60);
    const minutes = roundedTotal % 60;
    if (hours === 0) hours = 12;
    return `${hours}:${String(minutes).padStart(2, "0")}`;
  }

  function toSceneAngle(clockAngle) {
    return Math.PI / 2 - clockAngle;
  }

  function distort(angle, handAngle, pinAngle, coefficient) {
    const firstArc = mod(pinAngle - handAngle, FULL_CIRCLE);
    const secondArc = FULL_CIRCLE - firstArc;
    const delta = mod(angle - handAngle, FULL_CIRCLE);

    if (firstArc < 1e-7 || secondArc < 1e-7) return angle;
    if (delta <= firstArc) return mod(handAngle + coefficient * delta, FULL_CIRCLE);

    const compensation = (FULL_CIRCLE - coefficient * firstArc) / secondArc;
    return mod(handAngle + coefficient * firstArc + compensation * (delta - firstArc), FULL_CIRCLE);
  }

  function makeTextSprite(text) {
    const surface = document.createElement("canvas");
    surface.width = 192;
    surface.height = 96;
    const context = surface.getContext("2d");
    context.clearRect(0, 0, surface.width, surface.height);
    context.font = "700 58px Handjet, Arial Narrow, sans-serif";
    context.fillStyle = "#f2f6f5";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, surface.width / 2, surface.height / 2 + 3);
    const texture = new THREE.CanvasTexture(surface);
    texture.minFilter = THREE.LinearFilter;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(1.56, 0.78, 1);
    return sprite;
  }

  function buildDial() {
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(CLOCK_RADIUS, TICK_COUNT),
      new THREE.MeshBasicMaterial({ color: 0x101618 })
    );
    face.position.z = -0.08;
    dialGroup.add(face);

    const outerGlow = new THREE.Mesh(
      new THREE.RingGeometry(CLOCK_RADIUS * 1.005, CLOCK_RADIUS * 1.035, TICK_COUNT),
      new THREE.MeshBasicMaterial({ color: 0x49fbe1, transparent: true, opacity: 0.88, side: THREE.DoubleSide })
    );
    outerGlow.position.z = -0.02;
    dialGroup.add(outerGlow);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(CLOCK_RADIUS * 0.965, CLOCK_RADIUS * 0.972, TICK_COUNT),
      new THREE.MeshBasicMaterial({ color: 0x3d5155, side: THREE.DoubleSide })
    );
    dialGroup.add(innerRing);

    for (let index = 0; index < TICK_COUNT; index++) {
      const isHour = index % 12 === 0;
      ticks.setColorAt(index, new THREE.Color(isHour ? 0x49fbe1 : 0x718286));
      if (!isHour) continue;
      const label = makeTextSprite(String(index / 12 || 12));
      dialGroup.add(label);
      labelData.push(label);
    }
    dialGroup.add(ticks);
    placeMarks();

    const handShape = new THREE.Shape();
    const handLength = CLOCK_RADIUS * 0.82;
    handShape.moveTo(-0.09, -0.2);
    handShape.lineTo(0.09, -0.2);
    handShape.lineTo(0.06, handLength - 0.3);
    handShape.lineTo(0, handLength);
    handShape.lineTo(-0.06, handLength - 0.3);
    handShape.closePath();
    const hand = new THREE.Mesh(
      new THREE.ShapeGeometry(handShape),
      new THREE.MeshBasicMaterial({ color: 0x49fbe1 })
    );
    hand.name = "hourHand";
    hand.position.z = 0.12;
    dialGroup.add(hand);

    const hub = new THREE.Mesh(
      new THREE.CircleGeometry(0.13, 32),
      new THREE.MeshBasicMaterial({ color: 0xf2f6f5 })
    );
    hub.position.z = 0.15;
    dialGroup.add(hub);
  }

  function currentRealMinutes() {
    const now = new Date();
    return (now.getHours() % 12) * 60 + now.getMinutes() + now.getSeconds() / 60 + now.getMilliseconds() / 60000;
  }

  function getDistortionMinutes() {
    // As in the original artwork, elapsed time is measured from placing the pin.
    return simulationCoefficient * (Date.now() - pinSetTime) / 60000;
  }

  function updateMetrics(extraMinutes = getDistortionMinutes()) {
    if (baseSetMinutes === null) return;
    baseArrival.textContent = formatTime(baseSetMinutes);
    curvatureValue.textContent = simulationCoefficient.toFixed(2);
    distortionValue.textContent = `${extraMinutes.toFixed(2)} мин`;
    projectedArrival.textContent = formatTime(baseSetMinutes + extraMinutes);
  }

  function ensurePin() {
    if (redPin) return;
    redPin = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xff6685 })
    );
    redPin.position.z = 0.2;
    dialGroup.add(redPin);
  }

  function positionPin(totalMinutes) {
    ensurePin();
    const displayAngle = mod(totalMinutes / 720 * FULL_CIRCLE, FULL_CIRCLE);
    const sceneAngle = toSceneAngle(displayAngle);
    redPin.position.x = Math.cos(sceneAngle) * CLOCK_RADIUS;
    redPin.position.y = Math.sin(sceneAngle) * CLOCK_RADIUS;
  }

  function placeMarks(handAngle, coefficient) {
    for (let index = 0; index < TICK_COUNT; index++) {
      const baseAngle = index / TICK_COUNT * FULL_CIRCLE;
      const angle = handAngle === undefined ? baseAngle : distort(baseAngle, handAngle, aPinClock, coefficient);
      const isHour = index % 12 === 0;
      const length = isHour ? 0.5 : 0.2;
      const x = Math.sin(angle), y = Math.cos(angle);
      const radius = CLOCK_RADIUS - length / 2 - 0.06;
      tick.position.set(x * radius, y * radius, 0.04);
      tick.scale.set(isHour ? 0.075 : 0.025, length, 1);
      tick.rotation.z = -angle;
      tick.updateMatrix();
      ticks.setMatrixAt(index, tick.matrix);
      if (isHour) {
        const r = CLOCK_RADIUS - 0.96;
        labelData[index / 12].position.set(x * r, y * r, 0.09);
      }
    }
    ticks.instanceMatrix.needsUpdate = true;
  }

  function setPinFromAngle(clockAngle) {
    aPinClock = mod(clockAngle, FULL_CIRCLE);
    baseSetMinutes = aPinClock / FULL_CIRCLE * 720;
    simulationStarted = false;
    startButton.setAttribute("aria-pressed", "false");
    pinSetTime = Date.now();
    simulationCoefficient = readCoefficient(false) ?? 1;
    placeMarks();
    positionPin(baseSetMinutes);
    updateMetrics(0);

    const roundedMinutes = mod(Math.round(baseSetMinutes), 720);
    const hours24 = Math.floor(roundedMinutes / 60) || 12;
    const minutes = roundedMinutes % 60;
    pinTimeInput.value = `${String(hours24).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
    setMessage(`Булавка установлена на ${formatTime(baseSetMinutes)}. Можно запускать вычисления.`);
    wakeRenderer();
  }

  function readCoefficient(reportError = true) {
    const value = Number.parseFloat(coefficientInput.value);
    if (!coefficientInput.checkValidity() || !Number.isFinite(value)) {
      if (reportError) setMessage("Введите числовое значение коэффициента K.", "error");
      return null;
    }
    return value;
  }

  function updateDial(handAngle, coefficient, extraMinutes) {
    placeMarks(handAngle, coefficient);
    positionPin(baseSetMinutes + extraMinutes);
    updateMetrics(extraMinutes);
  }

  function onClockPointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const point = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(clockPlane, point)) return;
    const distance = Math.hypot(point.x, point.y);
    if (distance > CLOCK_RADIUS * 1.08 || distance < 0.12) {
      setMessage("Установите булавку внутри контура циферблата.", "error");
      return;
    }
    const sceneAngle = Math.atan2(point.y, point.x);
    setPinFromAngle(Math.PI / 2 - sceneAngle);
  }

  function setPinFromInput() {
    if (!pinTimeInput.value) {
      setMessage("Укажите время для установки булавки.", "error");
      return;
    }
    const [hours, minutes] = pinTimeInput.value.split(":").map(Number);
    const totalMinutes = (hours % 12) * 60 + minutes;
    setPinFromAngle(totalMinutes / 720 * FULL_CIRCLE);
    pinTimeInput.value = [hours, minutes].map(n => String(n).padStart(2, "0")).join(":");
  }

  function startSimulation() {
    if (aPinClock === null) {
      setMessage("Сначала установите булавку на циферблате.", "error");
      return;
    }
    if (simulationStarted) {
      setMessage("Вычисления уже запущены.");
      return;
    }
    const coefficient = readCoefficient();
    if (coefficient === null) return;
    simulationCoefficient = coefficient;
    simulationStarted = true;
    startButton.setAttribute("aria-pressed", "true");
    setMessage(`Вычисления запущены. K = ${simulationCoefficient.toFixed(2)}.`);
    wakeRenderer();
  }

  function stopSimulation() {
    if (!simulationStarted) {
      setMessage("Сначала запустите вычисления.", "error");
      return;
    }
    const accumulatedDistortion = getDistortionMinutes();
    simulationStarted = false;
    startButton.setAttribute("aria-pressed", "false");
    updateDial(currentRealMinutes() / 720 * FULL_CIRCLE, simulationCoefficient, accumulatedDistortion);
    setMessage(`Пришествие зафиксировано. Итоговое дополнительное время: ${accumulatedDistortion.toFixed(2)} мин.`);
    wakeRenderer();
  }

  function resizeRenderer() {
    const width = Math.max(1, canvasHost.clientWidth);
    const height = Math.max(1, canvasHost.clientHeight);
    camera.aspect = width / height;
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const halfSize = CLOCK_RADIUS * 1.2;
    const verticalDistance = halfSize / Math.tan(verticalFov / 2);
    const horizontalDistance = halfSize / (Math.tan(verticalFov / 2) * camera.aspect);
    camera.position.set(0, 0, Math.max(verticalDistance, horizontalDistance));
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    wakeRenderer();
  }

  function scheduleFrame(delay) {
    if (animationScheduled || document.hidden || (!stageVisible && !simulationStarted)) return;
    animationScheduled = true;
    const generation = renderGeneration;
    animationTimer = window.setTimeout(() => {
      animationTimer = null;
      window.requestAnimationFrame(() => animate(generation));
    }, delay);
  }

  function wakeRenderer() {
    if (animationTimer !== null) window.clearTimeout(animationTimer);
    animationTimer = null;
    animationScheduled = false;
    renderGeneration += 1;
    scheduleFrame(0);
  }

  function pauseRenderer() {
    if (animationTimer !== null) window.clearTimeout(animationTimer);
    animationTimer = null;
    animationScheduled = false;
    renderGeneration += 1;
  }

  function animate(generation) {
    if (generation !== renderGeneration) return;
    animationScheduled = false;
    if (document.hidden) return;
    if (!stageVisible) {
      if (simulationStarted) {
        updateMetrics();
        scheduleFrame(250);
      }
      return;
    }
    const realMinutes = currentRealMinutes();
    const handAngle = realMinutes / 720 * FULL_CIRCLE;
    const hourHand = dialGroup.getObjectByName("hourHand");
    hourHand.rotation.z = -handAngle;

    if (simulationStarted && aPinClock !== null) {
      updateDial(handAngle, simulationCoefficient, getDistortionMinutes());
    }
    renderer.render(scene, camera);
    scheduleFrame(simulationStarted ? 33 : 500);
  }

  buildDial();
  resizeRenderer();
  wakeRenderer();

  renderer.domElement.addEventListener("pointerup", onClockPointer);
  renderer.domElement.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    setMessage("Графический контекст потерян. Обновите страницу, чтобы продолжить.", "error");
  });
  setPinButton.addEventListener("click", setPinFromInput);
  startButton.addEventListener("click", startSimulation);
  arrivalButton.addEventListener("click", stopSimulation);

  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(resizeRenderer);
    resizeObserver.observe(canvasHost);
  } else {
    window.addEventListener("resize", resizeRenderer, { passive: true });
  }

  if ("IntersectionObserver" in window) {
    intersectionObserver = new IntersectionObserver(([entry]) => {
      stageVisible = entry.isIntersecting;
      if (stageVisible || simulationStarted) wakeRenderer();
      else pauseRenderer();
    }, { threshold: 0.01 });
    intersectionObserver.observe(canvasHost);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseRenderer();
    else wakeRenderer();
  });
})();
