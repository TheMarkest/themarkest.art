(() => {
  'use strict';

  const sceneHost = document.getElementById('crss-scene');
  const shell = document.querySelector('.crss-shell');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (!sceneHost || !shell || !window.THREE) return;

  let reducedMotion = reducedMotionQuery.matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const compactDevice = window.matchMedia('(max-width: 720px)').matches;
  const lowMemory = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !compactDevice && !lowMemory,
      powerPreference: 'high-performance',
      precision: compactDevice ? 'mediump' : 'highp'
    });
  } catch (error) {
    return;
  }

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x06090a, 0.023);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  const artifact = new THREE.Group();
  artifact.rotation.set(-0.045, -0.3, -0.012);
  const crossRoot = new THREE.Group();
  const model = new THREE.Group();
  const ghostCyan = new THREE.Group();
  const ghostMagenta = new THREE.Group();
  const particlesGroup = new THREE.Group();
  const clock = new THREE.Clock(false);
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const railMeshes = [];
  const haloMaterials = [];
  const geometryCache = new Map();
  const edgeGeometryCache = new Map();

  let animationFrame = 0;
  let elapsed = 0;
  let lastFrameAt = 0;
  let visible = !document.hidden;
  let nextGlitchAt = 2.8 + Math.random() * 2.2;
  let glitchUntil = 0;
  let glitchActive = false;

  renderer.setClearColor(0x06090a, 0);
  renderer.setPixelRatio(1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  sceneHost.appendChild(renderer.domElement);

  scene.add(artifact, particlesGroup);
  artifact.add(crossRoot);
  crossRoot.add(model, ghostCyan, ghostMagenta);

  const metalMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x0a1416,
    metalness: 0.94,
    roughness: 0.27,
    clearcoat: 0.18,
    clearcoatRoughness: 0.34,
    emissive: 0x010303,
    emissiveIntensity: 0.14
  });
  const weldMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x060e10,
    metalness: 0.91,
    roughness: 0.43,
    clearcoat: 0.08,
    clearcoatRoughness: 0.5
  });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x01483e,
    emissive: 0x00ffe1,
    emissiveIntensity: 1.3,
    metalness: 0.05,
    roughness: 0.16,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: 0xd8fff9,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  });
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: 0x00fbd3,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false
  });
  const steelEdgeMaterial = new THREE.LineBasicMaterial({
    color: 0x728d8b,
    transparent: true,
    opacity: 0.16,
    depthWrite: false
  });
  const cyanLineMaterial = new THREE.LineBasicMaterial({
    color: 0x49fbe1,
    transparent: true,
    opacity: 0.74,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  const magentaLineMaterial = new THREE.LineBasicMaterial({
    color: 0xff315f,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });

  const roundedRect = (width, height, radius) => {
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-halfWidth + radius, -halfHeight);
    shape.lineTo(halfWidth - radius, -halfHeight);
    shape.quadraticCurveTo(halfWidth, -halfHeight, halfWidth, -halfHeight + radius);
    shape.lineTo(halfWidth, halfHeight - radius);
    shape.quadraticCurveTo(halfWidth, halfHeight, halfWidth - radius, halfHeight);
    shape.lineTo(-halfWidth + radius, halfHeight);
    shape.quadraticCurveTo(-halfWidth, halfHeight, -halfWidth, halfHeight - radius);
    shape.lineTo(-halfWidth, -halfHeight + radius);
    shape.quadraticCurveTo(-halfWidth, -halfHeight, -halfWidth + radius, -halfHeight);
    return shape;
  };

  const beveledBoxGeometry = (size) => {
    const key = `${size.x.toFixed(3)}:${size.y.toFixed(3)}:${size.z.toFixed(3)}`;
    if (geometryCache.has(key)) return geometryCache.get(key);

    const smallestSide = Math.min(size.x, size.y, size.z);
    const radius = Math.max(0.012, smallestSide * 0.16);
    const bevelThickness = Math.min(radius * 0.72, size.z * 0.16);
    const depth = Math.max(0.002, size.z - bevelThickness * 2);
    const geometry = new THREE.ExtrudeGeometry(roundedRect(size.x, size.y, radius), {
      depth,
      steps: 1,
      curveSegments: 1,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: radius * 0.55,
      bevelThickness
    });
    geometry.translate(0, 0, -depth / 2);
    geometry.computeVertexNormals();
    geometryCache.set(key, geometry);
    return geometry;
  };

  const boxGeometry = (size) => new THREE.BoxGeometry(size.x, size.y, size.z);

  const edgeGeometry = (geometry) => {
    if (!edgeGeometryCache.has(geometry.uuid)) {
      edgeGeometryCache.set(geometry.uuid, new THREE.EdgesGeometry(geometry, 34));
    }
    return edgeGeometryCache.get(geometry.uuid);
  };

  const addBox = (parent, size, position, material, beveled = false) => {
    const geometry = beveled ? beveledBoxGeometry(size) : boxGeometry(size);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position.x, position.y, position.z);
    parent.add(mesh);
    return mesh;
  };

  const addRail = (size, position, material = metalMaterial) => {
    const rail = addBox(model, size, position, material, true);
    const highlights = new THREE.LineSegments(edgeGeometry(rail.geometry), steelEdgeMaterial);
    highlights.position.copy(rail.position);
    model.add(highlights);
    railMeshes.push(rail);
    return rail;
  };

  const tube = 0.15;
  const depth = 1.08;
  const zEdge = (depth - tube) / 2;
  const vertical = { width: 1.42, height: 8.72, centerY: -0.64 };
  const horizontal = { width: 7.28, height: 1.3, centerY: 0.92 };

  [-1, 1].forEach((xSign) => {
    [-1, 1].forEach((zSign) => {
      addRail(
        { x: tube, y: vertical.height, z: tube },
        { x: xSign * (vertical.width - tube) / 2, y: vertical.centerY, z: zSign * zEdge }
      );
    });
  });

  [-1, 1].forEach((ySign) => {
    [-1, 1].forEach((zSign) => {
      addRail(
        { x: horizontal.width, y: tube, z: tube },
        { x: 0, y: horizontal.centerY + ySign * (horizontal.height - tube) / 2, z: zSign * zEdge }
      );
    });
  });

  const addEndFrame = (axis, coordinate, span, centerY = 0) => {
    if (axis === 'y') {
      [-1, 1].forEach((zSign) => {
        addRail(
          { x: vertical.width, y: tube, z: tube },
          { x: 0, y: coordinate, z: zSign * zEdge },
          weldMaterial
        );
      });
      [-1, 1].forEach((xSign) => {
        addRail(
          { x: tube, y: tube, z: depth },
          { x: xSign * (vertical.width - tube) / 2, y: coordinate, z: 0 },
          weldMaterial
        );
      });
      return;
    }

    [-1, 1].forEach((zSign) => {
      addRail(
        { x: tube, y: span, z: tube },
        { x: coordinate, y: centerY, z: zSign * zEdge },
        weldMaterial
      );
    });
    [-1, 1].forEach((ySign) => {
      addRail(
        { x: tube, y: tube, z: depth },
        { x: coordinate, y: centerY + ySign * (span - tube) / 2, z: 0 },
        weldMaterial
      );
    });
  };

  addEndFrame('y', vertical.centerY + vertical.height / 2, vertical.width);
  addEndFrame('y', vertical.centerY - vertical.height / 2, vertical.width);
  addEndFrame('x', horizontal.width / 2, horizontal.height, horizontal.centerY);
  addEndFrame('x', -horizontal.width / 2, horizontal.height, horizontal.centerY);

  addBox(
    model,
    { x: 0.94, y: vertical.height - 0.32, z: 0.62 },
    { x: 0, y: vertical.centerY, z: 0 },
    glassMaterial
  );
  addBox(
    model,
    { x: horizontal.width - 0.32, y: 0.84, z: 0.62 },
    { x: 0, y: horizontal.centerY, z: 0 },
    glassMaterial
  );
  addBox(
    model,
    { x: 0.11, y: vertical.height - 0.42, z: 0.11 },
    { x: 0, y: vertical.centerY, z: 0.2 },
    coreMaterial
  );
  addBox(
    model,
    { x: horizontal.width - 0.42, y: 0.11, z: 0.11 },
    { x: 0, y: horizontal.centerY, z: 0.2 },
    coreMaterial
  );
  addBox(
    model,
    { x: 1.08, y: vertical.height - 0.08, z: 0.74 },
    { x: 0, y: vertical.centerY, z: 0 },
    glowMaterial
  );
  addBox(
    model,
    { x: horizontal.width - 0.06, y: 0.98, z: 0.74 },
    { x: 0, y: horizontal.centerY, z: 0 },
    glowMaterial
  );

  const centerCore = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10), coreMaterial);
  centerCore.position.set(0, horizontal.centerY, 0.24);
  model.add(centerCore);

  const collarSize = { width: 1.72, height: 1.66, depth: 1.2 };
  const collarTube = 0.2;
  const collarZ = (collarSize.depth - collarTube) / 2;

  [-1, 1].forEach((xSign) => {
    [-1, 1].forEach((zSign) => {
      addRail(
        { x: collarTube, y: collarSize.height, z: collarTube },
        { x: xSign * (collarSize.width - collarTube) / 2, y: horizontal.centerY, z: zSign * collarZ },
        weldMaterial
      );
    });
  });
  [-1, 1].forEach((ySign) => {
    [-1, 1].forEach((zSign) => {
      addRail(
        { x: collarSize.width, y: collarTube, z: collarTube },
        { x: 0, y: horizontal.centerY + ySign * (collarSize.height - collarTube) / 2, z: zSign * collarZ },
        weldMaterial
      );
    });
  });
  [-1, 1].forEach((xSign) => {
    [-1, 1].forEach((ySign) => {
      addRail(
        { x: collarTube, y: collarTube, z: collarSize.depth },
        {
          x: xSign * (collarSize.width - collarTube) / 2,
          y: horizontal.centerY + ySign * (collarSize.height - collarTube) / 2,
          z: 0
        },
        weldMaterial
      );
    });
  });

  railMeshes.forEach((rail) => {
    const edges = edgeGeometry(rail.geometry);
    const cyanLines = new THREE.LineSegments(edges, cyanLineMaterial);
    const magentaLines = new THREE.LineSegments(edges, magentaLineMaterial);
    cyanLines.position.copy(rail.position);
    magentaLines.position.copy(rail.position);
    ghostCyan.add(cyanLines);
    ghostMagenta.add(magentaLines);
  });
  ghostCyan.visible = false;
  ghostMagenta.visible = false;

  crossRoot.position.y = -vertical.centerY;

  const createHaloTexture = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(224,255,251,0.88)');
    gradient.addColorStop(0.08, 'rgba(73,251,225,0.54)');
    gradient.addColorStop(0.34, 'rgba(36,238,216,0.16)');
    gradient.addColorStop(0.72, 'rgba(12,142,132,0.035)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(canvas);
  };

  const haloTexture = createHaloTexture();
  if (haloTexture) {
    [
      { y: 0.2, scale: 10.4, opacity: 0.82 },
      { y: 2.35, scale: 4.1, opacity: 0.44 },
      { y: -3.0, scale: 4.4, opacity: 0.4 }
    ].forEach((haloData) => {
      const material = new THREE.SpriteMaterial({
        map: haloTexture,
        color: 0x04efc7,
        transparent: true,
        opacity: haloData.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const halo = new THREE.Sprite(material);
      halo.position.set(0, haloData.y, -0.78);
      halo.scale.set(haloData.scale, haloData.scale, 1);
      artifact.add(halo);
      haloMaterials.push(material);
    });
  }

  scene.add(new THREE.HemisphereLight(0xd9fffb, 0x040809, 0.76));
  scene.add(new THREE.AmbientLight(0xb9d4d1, 0.28));

  const keyLight = new THREE.DirectionalLight(0xf3ffff, 1.85);
  keyLight.position.set(-4.8, 6.5, 8.5);
  scene.add(keyLight);

  const sideLight = new THREE.DirectionalLight(0x8edbd5, 0.82);
  sideLight.position.set(7, -1, 5);
  scene.add(sideLight);

  const rimLight = new THREE.DirectionalLight(0xff315f, 0.34);
  rimLight.position.set(5, 1, -6);
  scene.add(rimLight);

  const topLight = new THREE.PointLight(0xffffff, 1.4, 15, 1.7);
  topLight.position.set(-2.4, 5.2, 5.4);
  scene.add(topLight);

  [
    { y: 2.65, intensity: 2.45, distance: 6.2 },
    { y: 0.9, intensity: 3.4, distance: 7.2 },
    { y: -3.0, intensity: 2.15, distance: 5.8 }
  ].forEach((lightData) => {
    const light = new THREE.PointLight(0x49fbe1, lightData.intensity, lightData.distance, 1.75);
    light.position.set(0, lightData.y, 1.15);
    artifact.add(light);
  });

  const particleCount = compactDevice || lowMemory ? 72 : 150;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleColors = new Float32Array(particleCount * 3);
  const cyan = new THREE.Color(0x49fbe1);
  const grey = new THREE.Color(0x829492);

  for (let index = 0; index < particleCount; index += 1) {
    const offset = index * 3;
    particlePositions[offset] = (Math.random() - 0.5) * 22;
    particlePositions[offset + 1] = (Math.random() - 0.5) * 15;
    particlePositions[offset + 2] = -2 - Math.random() * 13;
    const color = Math.random() > 0.78 ? cyan : grey;
    particleColors[offset] = color.r;
    particleColors[offset + 1] = color.g;
    particleColors[offset + 2] = color.b;
  }

  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  particleGeometry.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));
  const particleMaterial = new THREE.PointsMaterial({
    size: compactDevice ? 0.032 : 0.043,
    vertexColors: true,
    transparent: true,
    opacity: 0.54,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  });
  particlesGroup.add(new THREE.Points(particleGeometry, particleMaterial));

  artifact.rotation.set(-0.045, -0.3, -0.012);

  const setRendererSize = () => {
    const width = sceneHost.clientWidth;
    const height = sceneHost.clientHeight;
    if (!width || !height) return;

    const aspect = width / height;
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect);
    const distanceForHeight = (10.15 / 2) / Math.tan(verticalFov / 2);
    const distanceForWidth = (8.15 / 2) / Math.tan(horizontalFov / 2);
    const cameraDistance = Math.max(distanceForHeight, distanceForWidth) * 1.12 + 0.45;
    const dprCap = compactDevice || lowMemory ? 1.3 : 1.65;

    camera.aspect = aspect;
    scene.fog.density = 0.34 / cameraDistance;
    camera.position.set(0, 0.04, cameraDistance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(width, height, false);
  };

  const startGlitch = () => {
    glitchActive = true;
    glitchUntil = elapsed + 0.1 + Math.random() * 0.06;
    ghostCyan.visible = true;
    ghostMagenta.visible = true;
    shell.classList.add('is-glitching');
  };

  const stopGlitch = () => {
    glitchActive = false;
    ghostCyan.visible = false;
    ghostMagenta.visible = false;
    ghostCyan.position.set(0, 0, 0);
    ghostMagenta.position.set(0, 0, 0);
    model.position.x = 0;
    shell.classList.remove('is-glitching');
    nextGlitchAt = elapsed + 3.2 + Math.random() * 3.6;
  };

  const draw = (timestamp = 0) => {
    animationFrame = 0;
    if (!visible) return;

    const frameInterval = 1000 / (compactDevice || lowMemory ? 30 : 60) - 1;
    if (!reducedMotion && timestamp - lastFrameAt < frameInterval) {
      animationFrame = window.requestAnimationFrame(draw);
      return;
    }
    lastFrameAt = timestamp;

    const delta = clock.running ? Math.min(clock.getDelta(), 0.05) : 0;
    elapsed += delta;
    pointer.x += (pointer.targetX - pointer.x) * 0.055;
    pointer.y += (pointer.targetY - pointer.y) * 0.055;

    if (!reducedMotion) {
      artifact.rotation.x = -0.045 + pointer.y * 0.065 + Math.sin(elapsed * 0.52) * 0.016;
      artifact.rotation.y = -0.3 + pointer.x * 0.115 + Math.sin(elapsed * 0.23) * 0.075;
      artifact.rotation.z = -0.012 + Math.sin(elapsed * 0.31) * 0.012;
      artifact.position.y = Math.sin(elapsed * 0.68) * 0.075;
      particlesGroup.rotation.y = elapsed * 0.007;
      particlesGroup.position.y = Math.sin(elapsed * 0.12) * 0.2;
      coreMaterial.opacity = 0.9 + Math.sin(elapsed * 1.9) * 0.08;
      glowMaterial.opacity = 0.16 + Math.sin(elapsed * 1.25) * 0.035;
      haloMaterials.forEach((material, index) => {
        const baseOpacity = index === 0 ? 0.75 : 0.4;
        material.opacity = baseOpacity + Math.sin(elapsed * (1.04 + index * 0.09)) * 0.08;
      });

      if (!glitchActive && elapsed >= nextGlitchAt) startGlitch();
      if (glitchActive) {
        const jitter = 0.035 + Math.random() * 0.075;
        ghostCyan.position.x = jitter;
        ghostCyan.position.y = (Math.random() - 0.5) * 0.07;
        ghostMagenta.position.x = -jitter * 0.86;
        ghostMagenta.position.y = (Math.random() - 0.5) * 0.07;
        model.position.x = (Math.random() - 0.5) * 0.052;
        if (elapsed >= glitchUntil) stopGlitch();
      }
    }

    renderer.render(scene, camera);
    if (!reducedMotion) animationFrame = window.requestAnimationFrame(draw);
  };

  const queueFrame = () => {
    if (!animationFrame && visible) animationFrame = window.requestAnimationFrame(draw);
  };

  const handlePointerMove = (event) => {
    const bounds = sceneHost.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    pointer.targetX = THREE.MathUtils.clamp(((event.clientX - bounds.left) / bounds.width - 0.5) * 2, -1, 1);
    pointer.targetY = THREE.MathUtils.clamp(((event.clientY - bounds.top) / bounds.height - 0.5) * 2, -1, 1);
  };

  const resetPointer = () => {
    pointer.targetX = 0;
    pointer.targetY = 0;
  };

  reducedMotionQuery.addEventListener('change', () => {
    reducedMotion = reducedMotionQuery.matches;
    if (reducedMotion) {
      clock.stop();
      stopGlitch();
    } else clock.start();
    queueFrame();
  });
  if (finePointer) {
    sceneHost.addEventListener('pointermove', handlePointerMove, { passive: true });
    sceneHost.addEventListener('pointerleave', resetPointer, { passive: true });
  }

  let resizeObserver = null;
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(() => {
      setRendererSize();
      queueFrame();
    });
    resizeObserver.observe(sceneHost);
  } else {
    window.addEventListener('resize', setRendererSize, { passive: true });
  }

  document.addEventListener('visibilitychange', () => {
    visible = !document.hidden;
    if (!visible) {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      clock.stop();
      return;
    }
    clock.start();
    queueFrame();
  });

  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    shell.classList.remove('webgl-ready', 'is-glitching');
  });

  renderer.domElement.addEventListener('webglcontextrestored', () => {
    setRendererSize();
    queueFrame();
    shell.classList.add('webgl-ready');
  });

  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    if (resizeObserver) resizeObserver.disconnect();
    renderer.dispose();
  }, { once: true });

  setRendererSize();
  renderer.render(scene, camera);
  shell.classList.add('webgl-ready');

  if (!reducedMotion) {
    clock.start();
    queueFrame();
  }
})();
