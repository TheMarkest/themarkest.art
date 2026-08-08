(() => {
  'use strict';

  const sceneHost = document.getElementById('crss-scene');
  const shell = document.querySelector('.crss-shell');
  const status = document.getElementById('crss-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!sceneHost || !shell || !status) return;

  const setStatus = (value) => {
    status.textContent = value;
  };

  if (!window.THREE) {
    setStatus('CSS FALLBACK // ONLINE');
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: window.innerWidth > 720,
      powerPreference: 'high-performance'
    });
  } catch (error) {
    setStatus('CSS FALLBACK // ONLINE');
    return;
  }

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x010304, 0.055);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  const clock = new THREE.Clock();
  const artifact = new THREE.Group();
  const model = new THREE.Group();
  const ghostCyan = new THREE.Group();
  const ghostMagenta = new THREE.Group();
  const particlesGroup = new THREE.Group();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const viewport = { width: 0, height: 0 };

  let animationFrame = 0;
  let visible = !document.hidden;
  let nextGlitchAt = 2.4;
  let glitchUntil = 0;
  let glitchActive = false;

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 720 ? 1.45 : 1.8));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  sceneHost.appendChild(renderer.domElement);

  scene.add(artifact);
  artifact.add(model, ghostCyan, ghostMagenta);
  scene.add(particlesGroup);

  const metalMaterial = new THREE.MeshStandardMaterial({
    color: 0x080d0f,
    metalness: 0.94,
    roughness: 0.34
  });
  const weldMaterial = new THREE.MeshStandardMaterial({
    color: 0x151c1e,
    metalness: 0.9,
    roughness: 0.46
  });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x052b2d,
    emissive: 0x063f40,
    emissiveIntensity: 0.9,
    metalness: 0.1,
    roughness: 0.24,
    transparent: true,
    opacity: 0.23,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: 0xaafff9,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: 0x21fff0,
    transparent: true,
    opacity: 0.13,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const cyanLineMaterial = new THREE.LineBasicMaterial({
    color: 0x43fff4,
    transparent: true,
    opacity: 0.64,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const magentaLineMaterial = new THREE.LineBasicMaterial({
    color: 0xff2b6d,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const addBox = (parent, size, position, material, rotation = null) => {
    const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position.x, position.y, position.z);
    if (rotation) mesh.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);
    parent.add(mesh);
    return mesh;
  };

  const addRail = (size, position, material = metalMaterial) => {
    const rail = addBox(model, size, position, material);
    rail.castShadow = false;
    rail.receiveShadow = false;
    return rail;
  };

  const tube = 0.14;
  const depth = 1.02;
  const zEdge = (depth - tube) / 2;
  const vertical = { width: 1.36, height: 8.72, centerY: -0.64 };
  const horizontal = { width: 7.24, height: 1.26, centerY: 0.92 };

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
    } else {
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
    }
  };

  addEndFrame('y', vertical.centerY + vertical.height / 2, vertical.width);
  addEndFrame('y', vertical.centerY - vertical.height / 2, vertical.width);
  addEndFrame('x', horizontal.width / 2, horizontal.height, horizontal.centerY);
  addEndFrame('x', -horizontal.width / 2, horizontal.height, horizontal.centerY);

  const verticalGlass = addBox(
    model,
    { x: 0.9, y: vertical.height - 0.36, z: 0.58 },
    { x: 0, y: vertical.centerY, z: 0 },
    glassMaterial
  );
  const horizontalGlass = addBox(
    model,
    { x: horizontal.width - 0.36, y: 0.78, z: 0.58 },
    { x: 0, y: horizontal.centerY, z: 0 },
    glassMaterial
  );

  addBox(
    model,
    { x: 0.13, y: vertical.height - 0.52, z: 0.13 },
    { x: 0, y: vertical.centerY, z: 0.18 },
    coreMaterial
  );
  addBox(
    model,
    { x: horizontal.width - 0.5, y: 0.13, z: 0.13 },
    { x: 0, y: horizontal.centerY, z: 0.18 },
    coreMaterial
  );
  addBox(
    model,
    { x: 1.02, y: vertical.height - 0.1, z: 0.7 },
    { x: 0, y: vertical.centerY, z: 0 },
    glowMaterial
  );
  addBox(
    model,
    { x: horizontal.width - 0.08, y: 0.92, z: 0.7 },
    { x: 0, y: horizontal.centerY, z: 0 },
    glowMaterial
  );

  const collarSize = { width: 1.68, height: 1.62, depth: 1.18 };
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

  const addGhostEdges = (mesh, parent, material) => {
    const edges = new THREE.EdgesGeometry(mesh.geometry, 18);
    const lines = new THREE.LineSegments(edges, material);
    lines.position.copy(mesh.position);
    lines.rotation.copy(mesh.rotation);
    parent.add(lines);
  };

  addGhostEdges(verticalGlass, ghostCyan, cyanLineMaterial);
  addGhostEdges(horizontalGlass, ghostCyan, cyanLineMaterial);
  addGhostEdges(verticalGlass, ghostMagenta, magentaLineMaterial);
  addGhostEdges(horizontalGlass, ghostMagenta, magentaLineMaterial);
  ghostCyan.visible = false;
  ghostMagenta.visible = false;

  const createHaloTexture = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(130,255,250,0.5)');
    gradient.addColorStop(0.16, 'rgba(50,255,243,0.24)');
    gradient.addColorStop(0.52, 'rgba(0,210,205,0.055)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(canvas);
  };

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: createHaloTexture(),
    color: 0x9dfff9,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  halo.position.set(0, 0.45, -0.75);
  halo.scale.set(10.8, 10.8, 1);
  artifact.add(halo);

  scene.add(new THREE.AmbientLight(0xb9d8d7, 0.3));

  const keyLight = new THREE.DirectionalLight(0xe8ffff, 1.45);
  keyLight.position.set(-4, 7, 8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xff2b6d, 0.62);
  rimLight.position.set(6, 0, -4);
  scene.add(rimLight);

  [
    { y: 2.55, intensity: 1.55, distance: 5 },
    { y: horizontal.centerY, intensity: 2.25, distance: 6.5 },
    { y: -3.4, intensity: 1.35, distance: 5 }
  ].forEach((lightData) => {
    const light = new THREE.PointLight(0x2ffff2, lightData.intensity, lightData.distance, 1.8);
    light.position.set(0, lightData.y, 1.1);
    artifact.add(light);
  });

  const particleCount = window.innerWidth < 720 ? 78 : 170;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleColors = new Float32Array(particleCount * 3);
  const cyan = new THREE.Color(0x42fff5);
  const grey = new THREE.Color(0x6c8586);

  for (let index = 0; index < particleCount; index += 1) {
    const offset = index * 3;
    particlePositions[offset] = (Math.random() - 0.5) * 23;
    particlePositions[offset + 1] = (Math.random() - 0.5) * 15;
    particlePositions[offset + 2] = -2 - Math.random() * 13;
    const color = Math.random() > 0.7 ? cyan : grey;
    particleColors[offset] = color.r;
    particleColors[offset + 1] = color.g;
    particleColors[offset + 2] = color.b;
  }

  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  particleGeometry.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));
  const particles = new THREE.Points(
    particleGeometry,
    new THREE.PointsMaterial({
      size: window.innerWidth < 720 ? 0.034 : 0.044,
      vertexColors: true,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    })
  );
  particlesGroup.add(particles);

  artifact.rotation.set(-0.055, -0.31, -0.018);
  model.rotation.set(0, 0, 0);

  const resize = () => {
    viewport.width = sceneHost.clientWidth;
    viewport.height = sceneHost.clientHeight;
    if (!viewport.width || !viewport.height) return;

    const aspect = viewport.width / viewport.height;
    camera.aspect = aspect;
    camera.position.set(0, 0.22, aspect < 0.72 ? 20.2 : aspect < 1 ? 15.8 : 14.8);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, viewport.width < 720 ? 1.45 : 1.8));
    renderer.setSize(viewport.width, viewport.height, false);
    artifact.scale.setScalar(aspect < 0.72 ? 0.82 : aspect < 1 ? 0.9 : 1);
    artifact.position.y = aspect < 0.72 ? 0.58 : 0.44;
  };

  const startGlitch = (elapsed) => {
    glitchActive = true;
    glitchUntil = elapsed + 0.09 + Math.random() * 0.07;
    ghostCyan.visible = true;
    ghostMagenta.visible = true;
    shell.classList.add('is-glitching');
  };

  const stopGlitch = (elapsed) => {
    glitchActive = false;
    ghostCyan.visible = false;
    ghostMagenta.visible = false;
    ghostCyan.position.set(0, 0, 0);
    ghostMagenta.position.set(0, 0, 0);
    model.position.x = 0;
    shell.classList.remove('is-glitching');
    nextGlitchAt = elapsed + 2.8 + Math.random() * 3.2;
  };

  const renderFrame = () => {
    animationFrame = 0;
    if (!visible) return;

    const elapsed = clock.getElapsedTime();
    pointer.x += (pointer.tx - pointer.x) * 0.045;
    pointer.y += (pointer.ty - pointer.y) * 0.045;

    if (!reducedMotion) {
      artifact.rotation.x = -0.055 + pointer.y * 0.075 + Math.sin(elapsed * 0.55) * 0.018;
      artifact.rotation.y = -0.31 + pointer.x * 0.12 + Math.sin(elapsed * 0.24) * 0.09;
      artifact.rotation.z = -0.018 + Math.sin(elapsed * 0.34) * 0.014;
      artifact.position.y += ((window.innerWidth < 720 ? 0.58 : 0.44) + Math.sin(elapsed * 0.7) * 0.1 - artifact.position.y) * 0.08;
      particlesGroup.rotation.y = elapsed * 0.008;
      particlesGroup.position.y = Math.sin(elapsed * 0.12) * 0.25;
      coreMaterial.opacity = 0.76 + Math.sin(elapsed * 2.1) * 0.1;
      halo.material.opacity = 0.5 + Math.sin(elapsed * 1.15) * 0.09;

      if (!glitchActive && elapsed >= nextGlitchAt) startGlitch(elapsed);
      if (glitchActive) {
        const jitter = 0.028 + Math.random() * 0.07;
        ghostCyan.position.x = jitter;
        ghostCyan.position.y = (Math.random() - 0.5) * 0.055;
        ghostMagenta.position.x = -jitter * 0.82;
        ghostMagenta.position.y = (Math.random() - 0.5) * 0.055;
        model.position.x = (Math.random() - 0.5) * 0.045;
        if (elapsed >= glitchUntil) stopGlitch(elapsed);
      }
    }

    renderer.render(scene, camera);

    if (!reducedMotion) animationFrame = window.requestAnimationFrame(renderFrame);
  };

  const queueFrame = () => {
    if (!animationFrame && visible) animationFrame = window.requestAnimationFrame(renderFrame);
  };

  window.addEventListener('pointermove', (event) => {
    pointer.tx = (event.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = (event.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  window.addEventListener('pointerleave', () => {
    pointer.tx = 0;
    pointer.ty = 0;
  }, { passive: true });

  window.addEventListener('resize', () => {
    resize();
    queueFrame();
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    visible = !document.hidden;
    if (!visible && animationFrame) {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    } else if (visible) {
      clock.getDelta();
      queueFrame();
    }
  });

  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    shell.classList.remove('webgl-ready');
    setStatus('CSS FALLBACK // ONLINE');
  });

  resize();
  renderer.render(scene, camera);
  shell.classList.add('webgl-ready');
  setStatus(reducedMotion ? 'SIGNAL LOCKED // STATIC' : 'SIGNAL LOCKED');
  queueFrame();
})();
