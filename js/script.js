(() => {
  const canvas = document.getElementById("gameCanvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070913);
  scene.fog = new THREE.FogExp2(0x070913, 0.0022);

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.5, 900);

  // Iluminación
  const ambientLight = new THREE.HemisphereLight(0x88b4ff, 0x1a102b, 0.9);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
  dirLight.position.set(80, 140, 60);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 10;
  dirLight.shadow.camera.far = 420;
  const d = 170;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  const cyanPoint = new THREE.PointLight(0x00f0ff, 2.2, 85);
  const pinkPoint = new THREE.PointLight(0xff1e7a, 2.2, 85);
  scene.add(cyanPoint, pinkPoint);

  // Audio procedural WebAudio
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  let audioEnabled = true;
  let engineOsc = null;
  let engineGain = null;
  let synthTimer = null;

  function playTone(freq, type = "sawtooth", duration = 0.14, volume = 0.08, slideFreq = null) {
    if (!audioEnabled) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function startEngineAudio() {
    if (!audioEnabled || engineOsc) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    engineOsc = audioCtx.createOscillator();
    engineGain = audioCtx.createGain();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 55;
    engineGain.gain.value = 0.035;
    engineOsc.connect(engineGain);
    engineGain.connect(audioCtx.destination);
    engineOsc.start();
  }

  function updateEngineAudio(speedRatio, drifting, nitro) {
    if (!engineOsc || !engineGain) return;
    if (!audioEnabled || gameState !== "race") {
      engineGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
      return;
    }
    const baseFreq = 52 + speedRatio * 125 + (drifting ? 22 : 0) + (nitro ? 38 : 0);
    engineOsc.frequency.setTargetAtTime(baseFreq, audioCtx.currentTime, 0.05);
    engineGain.gain.setTargetAtTime(0.025 + speedRatio * 0.04 + (nitro ? 0.025 : 0), audioCtx.currentTime, 0.06);
  }

  const synthNotes = [110, 110, 130.81, 146.83, 110, 164.81, 146.83, 130.81];
  let synthStep = 0;
  function startSynthLoop() {
    stopSynthLoop();
    synthTimer = setInterval(() => {
      if (audioEnabled && gameState === "race") {
        const note = synthNotes[synthStep % synthNotes.length];
        playTone(note, "triangle", 0.16, 0.045);
        synthStep++;
      }
    }, 185);
  }
  function stopEngineAudio() {
    if (!engineOsc) return;
    try { engineOsc.stop(); } catch (e) {}
    engineOsc.disconnect();
    engineGain.disconnect();
    engineOsc = null;
    engineGain = null;
  }

  function stopSynthLoop() {
    if (synthTimer) {
      clearInterval(synthTimer);
      synthTimer = null;
    }
  }

  // Vehículos y colores
  const VEHICLES = [
    {
      id: "apex",
      name: "APEX RS-X",
      tag: "RALLY",
      desc: "Compacto WRC con faros de rally, toma en techo y agarre explosivo.",
      color: 0x00f0ff,
      topSpeed: 74,
      accel: 54,
      handling: 1.12,
      drift: 1.08,
      armor: 105,
      weight: 1.0,
      archetype: "rally"
    },
    {
      id: "kitsune",
      name: "KITSUNE GT-R35",
      tag: "TWIN-TURBO",
      desc: "Coupé JDM de respuesta brutal con 4 pilotos neón y alerón cuello de cisne.",
      color: 0xff1e7a,
      topSpeed: 79,
      accel: 58,
      handling: 1.06,
      drift: 1.02,
      armor: 95,
      weight: 0.96,
      archetype: "gtr"
    },
    {
      id: "venom",
      name: "VENOM GTS-R",
      tag: "MUSCLE V10",
      desc: "Motor V10 de torque salvaje, escapes laterales y chasis pesado.",
      color: 0xffbe0b,
      topSpeed: 77,
      accel: 49,
      handling: 0.95,
      drift: 1.14,
      armor: 125,
      weight: 1.2,
      archetype: "muscle"
    },
    {
      id: "hyperion",
      name: "HYPERION Z-1",
      tag: "PROTOTIPO",
      desc: "Aerodinámica Le Mans con aleta dorsal y velocidad punta extrema.",
      color: 0x00f59b,
      topSpeed: 84,
      accel: 47,
      handling: 1.0,
      drift: 0.92,
      armor: 88,
      weight: 0.9,
      archetype: "hyper"
    },
    {
      id: "ronin",
      name: "RONIN EVO X",
      tag: "DRIFT SPEC",
      desc: "Caída negativa, intercooler expuesto y derrapes infinitos para subir el combo.",
      color: 0x9d4edd,
      topSpeed: 75,
      accel: 52,
      handling: 1.16,
      drift: 1.28,
      armor: 100,
      weight: 0.98,
      archetype: "drift"
    },
    {
      id: "titan",
      name: "TITAN H2-ARMOR",
      tag: "ASALTO",
      desc: "Defensa ariete, blindaje reforzado y embestidas devastadoras.",
      color: 0xff5400,
      topSpeed: 71,
      accel: 44,
      handling: 0.88,
      drift: 0.88,
      armor: 165,
      weight: 1.45,
      archetype: "truck"
    }
  ];

  const PAINT_COLORS = [
    { name: "Cian", hex: 0x00f0ff, css: "#00f0ff" },
    { name: "Rosa Neón", hex: 0xff1e7a, css: "#ff1e7a" },
    { name: "Ámbar", hex: 0xffbe0b, css: "#ffbe0b" },
    { name: "Esmeralda", hex: 0x00f59b, css: "#00f59b" },
    { name: "Violeta", hex: 0x9d4edd, css: "#9d4edd" },
    { name: "Blanco Titanio", hex: 0xf4f7ff, css: "#f4f7ff" }
  ];

  const POWERUPS = [
    { id: "shunt", name: "SHUNT", icon: "🎯", color: 0xff1e7a },
    { id: "nitro", name: "NITRO+", icon: "⚡", color: 0x00f0ff },
    { id: "barge", name: "BARGE", icon: "💥", color: 0xffbe0b },
    { id: "bolt", name: "BOLT x3", icon: "🔥", color: 0xff5400 },
    { id: "mine", name: "MINA", icon: "💣", color: 0x9d4edd },
    { id: "shield", name: "ESCUDO", icon: "🛡️", color: 0x00f59b },
    { id: "repair", name: "REPARAR", icon: "🔧", color: 0x3a86ff }
  ];

  let selectedVehicleIdx = 0;
  let selectedPaintHex = VEHICLES[0].color;

  // Construcción detallada de vehículos 3D
  function buildCarMesh(vehicleDef, paintHex, isPlayer = false) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: paintHex,
      roughness: 0.25,
      metalness: 0.65
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x121624,
      roughness: 0.6,
      metalness: 0.4
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x091326,
      roughness: 0.1,
      metalness: 0.9
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdbe5ff,
      roughness: 0.15,
      metalness: 0.95
    });
    const neonMat = new THREE.MeshBasicMaterial({ color: paintHex });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff });

    const arch = vehicleDef.archetype;
    const width = arch === "truck" ? 2.45 : arch === "hyper" ? 2.15 : 2.05;
    const length = arch === "truck" ? 4.8 : arch === "hyper" ? 4.65 : 4.3;
    const height = arch === "truck" ? 1.55 : arch === "hyper" ? 0.72 : 0.92;

    // Chasis inferior
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, 0.45, length), darkMat);
    chassis.position.y = 0.52;
    chassis.castShadow = true;
    group.add(chassis);

    // Carrocería principal
    const body = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, height * 0.55, length * 0.94), bodyMat);
    body.position.set(0, 0.75 + height * 0.2, 0);
    body.castShadow = true;
    group.add(body);

    // Cabina / techo
    const cabinLen = arch === "hyper" ? length * 0.52 : length * 0.44;
    const cabinH = arch === "truck" ? 0.95 : arch === "hyper" ? 0.36 : 0.56;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, cabinH, cabinLen), glassMat);
    cabin.position.set(0, 0.95 + height * 0.35 + cabinH * 0.4, arch === "hyper" ? 0.1 : -0.15);
    cabin.castShadow = true;
    group.add(cabin);

    // Detalles por arquetipo
    if (arch === "rally") {
      // Toma en el techo + 4 faros frontales + alerón doble
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.55), bodyMat);
      scoop.position.set(0, 1.56, -0.15);
      group.add(scoop);
      for (let i = -1.5; i <= 1.5; i += 1) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 12), headMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(i * 0.24, 0.98, length * 0.48);
        group.add(lamp);
      }
      const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 0.95, 0.1, 0.42), bodyMat);
      wing.position.set(0, 1.38, -length * 0.46);
      group.add(wing);
    } else if (arch === "gtr") {
      // Splitter frontal + alerón cuello de cisne + 4 pilotos circulares
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(width * 1.02, 0.08, 0.45), darkMat);
      splitter.position.set(0, 0.42, length * 0.48);
      group.add(splitter);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 1.04, 0.08, 0.38), neonMat);
      wing.position.set(0, 1.34, -length * 0.47);
      group.add(wing);
      [-0.62, -0.25, 0.25, 0.62].forEach((xOff) => {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.15, 16), tailMat);
        ring.rotation.y = Math.PI;
        ring.position.set(xOff, 0.92, -length * 0.48);
        group.add(ring);
      });
    } else if (arch === "muscle") {
      // Capó con doble joroba + escapes laterales cromados + franjas
      [-0.35, 0.35].forEach((xOff) => {
        const hump = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 1.35), bodyMat);
        hump.position.set(xOff, 1.05, 0.85);
        group.add(hump);
        const sidePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 10), chromeMat);
        sidePipe.rotation.x = Math.PI / 2;
        sidePipe.position.set(Math.sign(xOff) * (width * 0.52), 0.52, -0.1);
        group.add(sidePipe);
      });
    } else if (arch === "hyper") {
      // Aleta dorsal de tiburón + difusor
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 1.5), neonMat);
      fin.position.set(0, 1.18, -0.55);
      group.add(fin);
      const lightBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.09, 0.1), tailMat);
      lightBar.position.set(0, 0.82, -length * 0.48);
      group.add(lightBar);
    } else if (arch === "drift") {
      // Intercooler frontal + alerón inclinado
      const ic = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 0.2), chromeMat);
      ic.position.set(0, 0.62, length * 0.48);
      group.add(ic);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 1.08, 0.09, 0.4), neonMat);
      wing.position.set(0, 1.42, -length * 0.46);
      wing.rotation.x = 0.22;
      group.add(wing);
    } else if (arch === "truck") {
      // Bull-bar frontal + barra de luz en techo + rueda de repuesto
      const bullBar = new THREE.Mesh(new THREE.BoxGeometry(width * 1.06, 0.55, 0.25), chromeMat);
      bullBar.position.set(0, 0.68, length * 0.52);
      group.add(bullBar);
      const roofBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.14, 0.22), headMat);
      roofBar.position.set(0, 1.98, 0.25);
      group.add(roofBar);
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.32, 16), darkMat);
      spare.rotation.x = Math.PI / 2;
      spare.position.set(0, 1.15, -length * 0.52);
      group.add(spare);
    }

    // Faros delanteros y traseros base
    [-width * 0.34, width * 0.34].forEach((xOff) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.08), headMat);
      hl.position.set(xOff, 0.84, length * 0.48);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), tailMat);
      tl.position.set(xOff, 0.88, -length * 0.48);
      group.add(tl);
    });

    // Ruedas con camber opcional en drift
    const wheelRadius = arch === "truck" ? 0.64 : 0.44;
    const wheelWidth = arch === "truck" ? 0.42 : 0.3;
    const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 18);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.58, wheelRadius * 0.58, wheelWidth + 0.02, 12);
    rimGeo.rotateZ(Math.PI / 2);

    const wheels = [];
    const wheelPositions = [
      [-width * 0.52, wheelRadius, length * 0.31, true],
      [width * 0.52, wheelRadius, length * 0.31, true],
      [-width * 0.52, wheelRadius, -length * 0.31, false],
      [width * 0.52, wheelRadius, -length * 0.31, false]
    ];

    wheelPositions.forEach(([wx, wy, wz, isFront], idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wMesh = new THREE.Mesh(wheelGeo, darkMat);
      wMesh.castShadow = true;
      const rMesh = new THREE.Mesh(rimGeo, neonMat);
      if (arch === "drift") {
        wMesh.rotation.x = idx % 2 === 0 ? 0.16 : -0.16;
        rMesh.rotation.x = wMesh.rotation.x;
      }
      pivot.add(wMesh, rMesh);
      group.add(pivot);
      wheels.push({ pivot, wMesh, isFront });
    });

    // Llamas de nitro y escudo
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const leftFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.3, 10), flameMat);
    leftFlame.rotation.x = -Math.PI / 2;
    leftFlame.position.set(-0.42, 0.68, -length * 0.54);
    leftFlame.visible = false;

    const rightFlame = leftFlame.clone();
    rightFlame.position.x = 0.42;
    group.add(leftFlame, rightFlame);

    const shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.75, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0x00f59b,
        transparent: true,
        opacity: 0.24,
        wireframe: true
      })
    );
    shieldMesh.position.y = 1.0;
    shieldMesh.visible = false;
    group.add(shieldMesh);

    if (isPlayer) {
      const underGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(width * 1.15, length * 1.05),
        new THREE.MeshBasicMaterial({
          color: paintHex,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide
        })
      );
      underGlow.rotation.x = Math.PI / 2;
      underGlow.position.y = 0.08;
      group.add(underGlow);
    }

    return { group, wheels, leftFlame, rightFlame, shieldMesh };
  }

  // Circuito cerrado 3D con rampas y potenciadores
  const trackControlPoints = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -110),
    new THREE.Vector3(75, 2, -185),
    new THREE.Vector3(185, 0, -165),
    new THREE.Vector3(230, 3, -65),
    new THREE.Vector3(175, 0, 35),
    new THREE.Vector3(215, 2, 135),
    new THREE.Vector3(120, 0, 205),
    new THREE.Vector3(15, 1, 160),
    new THREE.Vector3(-25, 0, 75)
  ];

  const trackCurve = new THREE.CatmullRomCurve3(trackControlPoints, true, "catmullrom", 0.5);
  const TRACK_WIDTH = 28;
  const TRACK_SAMPLES = 260;

  function buildTrack() {
    const roadGeo = new THREE.BufferGeometry();
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const t = i / TRACK_SAMPLES;
      const pt = trackCurve.getPointAt(t);
      const tangent = trackCurve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();

      const leftPt = pt.clone().addScaledVector(right, -TRACK_WIDTH * 0.5);
      const rightPt = pt.clone().addScaledVector(right, TRACK_WIDTH * 0.5);

      positions.push(leftPt.x, leftPt.y + 0.05, leftPt.z);
      positions.push(rightPt.x, rightPt.y + 0.05, rightPt.z);

      uvs.push(0, t * 28);
      uvs.push(1, t * 28);

      if (i < TRACK_SAMPLES) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const dIdx = a + 3;
        indices.push(a, c, b, b, c, dIdx);
      }
    }

    roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x13192c,
      roughness: 0.55,
      metalness: 0.25
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Bordes neón y postes
    const railMatCyan = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const railMatPink = new THREE.MeshBasicMaterial({ color: 0xff1e7a });

    for (let i = 0; i < TRACK_SAMPLES; i += 2) {
      const t1 = i / TRACK_SAMPLES;
      const t2 = (i + 2) / TRACK_SAMPLES;
      const p1 = trackCurve.getPointAt(t1);
      const p2 = trackCurve.getPointAt(t2);
      const tan1 = trackCurve.getTangentAt(t1).normalize();
      const right1 = new THREE.Vector3().crossVectors(tan1, new THREE.Vector3(0, 1, 0)).normalize();

      [-1, 1].forEach((side) => {
        const a = p1.clone().addScaledVector(right1, side * (TRACK_WIDTH * 0.5 + 0.4));
        const b = p2.clone().addScaledVector(right1, side * (TRACK_WIDTH * 0.5 + 0.4));
        const mid = a.clone().add(b).multiplyScalar(0.5);
        mid.y += 0.65;
        const segLen = a.distanceTo(b);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.35, segLen + 0.1), side < 0 ? railMatCyan : railMatPink);
        rail.position.copy(mid);
        rail.lookAt(b.x, b.y + 0.65, b.z);
        scene.add(rail);
      });

      if (i % 16 === 0) {
        const pillarPos = p1.clone().addScaledVector(right1, (i % 32 === 0 ? 1 : -1) * (TRACK_WIDTH * 0.5 + 3.5));
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 24, 2.4),
          new THREE.MeshStandardMaterial({ color: 0x0d1324, roughness: 0.4, metalness: 0.7 })
        );
        tower.position.set(pillarPos.x, 12, pillarPos.z);
        scene.add(tower);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.4, 2.5), i % 32 === 0 ? railMatPink : railMatCyan);
        strip.position.set(pillarPos.x, 18, pillarPos.z);
        scene.add(strip);
      }
    }

    // Suelo base
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1200, 1200),
      new THREE.MeshStandardMaterial({ color: 0x060811, roughness: 0.9 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.3;
    ground.receiveShadow = true;
    scene.add(ground);
  }

  buildTrack();

  // Rampas de salto
  const ramps = [];
  function createRamps() {
    const rampTs = [0.18, 0.52, 0.84];
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xffbe0b,
      emissive: 0x553300,
      roughness: 0.3,
      metalness: 0.6
    });
    rampTs.forEach((rt) => {
      const pt = trackCurve.getPointAt(rt);
      const tan = trackCurve.getTangentAt(rt).normalize();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.3, 9.0), rampMat);
      mesh.position.set(pt.x, pt.y + 0.55, pt.z);
      mesh.lookAt(pt.x + tan.x * 10, pt.y + 1.5, pt.z + tan.z * 10);
      mesh.rotateX(-0.16);
      scene.add(mesh);
      ramps.push({ t: rt, pos: pt.clone(), mesh });
    });
  }
  createRamps();

  // Cajas de potenciadores en el circuito
  const pickupNodes = [];
  function createPickups() {
    const pickupTs = [0.06, 0.13, 0.23, 0.31, 0.4, 0.48, 0.58, 0.67, 0.76, 0.89, 0.95];
    const boxGeo = new THREE.OctahedronGeometry(1.35, 0);
    const boxMat = new THREE.MeshBasicMaterial({ color: 0xffbe0b, wireframe: true });
    const coreGeo = new THREE.OctahedronGeometry(0.65, 0);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

    pickupTs.forEach((ptT, idx) => {
      [-5.5, 0, 5.5].forEach((latOffset, laneIdx) => {
        const pt = trackCurve.getPointAt(ptT);
        const tan = trackCurve.getTangentAt(ptT).normalize();
        const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
        const worldPos = pt.clone().addScaledVector(right, latOffset);
        worldPos.y += 1.65;

        const grp = new THREE.Group();
        grp.position.copy(worldPos);
        const outer = new THREE.Mesh(boxGeo, boxMat);
        const inner = new THREE.Mesh(coreGeo, coreMat);
        grp.add(outer, inner);
        scene.add(grp);

        pickupNodes.push({
          id: `${idx}-${laneIdx}`,
          t: ptT,
          pos: worldPos,
          mesh: grp,
          cooldown: 0
        });
      });
    });
  }
  createPickups();

  // Proyectiles, minas y partículas
  const projectiles = [];
  const mines = [];
  const particles = [];

  // Geometría y materiales compartidos: antes se creaban nuevos en cada explosión
  // y nunca se liberaban, lo que llenaba la memoria de la GPU.
  const particleGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  const particleMats = new Map();
  function spawnParticles(origin, colorHex, count = 16, speedScale = 1) {
    if (particles.length > 600) return;
    const geo = particleGeo;
    let mat = particleMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      particleMats.set(colorHex, mat);
    }
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(origin);
      scene.add(m);
      particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 28 * speedScale,
          (Math.random() * 14 + 3) * speedScale,
          (Math.random() - 0.5) * 28 * speedScale
        ),
        life: 0.45 + Math.random() * 0.35
      });
    }
  }

  // Estado del juego y corredores
  let gameState = "menu"; // "menu" | "race" | "end"
  const TOTAL_LAPS = 3;
  let raceTime = 0;
  let fans = 0;
  let combo = 1;
  let comboTimer = 0;
  let screenShake = 0;
  let statusMessage = "";
  let statusTimer = 0;

  function setStatus(msg, sec = 2.0) {
    statusMessage = msg;
    statusTimer = sec;
  }

  function addKillFeed(text) {
    const feed = document.getElementById("killFeed");
    const div = document.createElement("div");
    div.className = "kill-item";
    div.textContent = text;
    feed.prepend(div);
    while (feed.children.length > 4) {
      feed.removeChild(feed.lastChild);
    }
    setTimeout(() => {
      if (div.parentNode) div.parentNode.removeChild(div);
    }, 3200);
  }

  class Racer {
    constructor(def, paintHex, isPlayer, gridIndex) {
      this.def = def;
      this.paintHex = paintHex;
      this.isPlayer = isPlayer;
      this.gridIndex = gridIndex;

      this.visual = buildCarMesh(def, paintHex, isPlayer);
      scene.add(this.visual.group);

      this.slots = [null, null, null];
      this.selectedSlot = 0;

      this.reset(gridIndex);
    }

    reset(gridIndex = this.gridIndex) {
      const startT = 0.96 - gridIndex * 0.014;
      const tNorm = ((startT % 1) + 1) % 1;
      const pt = trackCurve.getPointAt(tNorm);
      const tan = trackCurve.getTangentAt(tNorm).normalize();
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      const lane = (gridIndex % 2 === 0 ? -1 : 1) * 4.2;

      this.pos = pt.clone().addScaledVector(right, lane);
      this.pos.y = pt.y;
      this.vel = new THREE.Vector3();
      this.heading = Math.atan2(tan.x, tan.z);
      this.speed = 0;
      this.vy = 0;
      this.grounded = true;
      this.steerAngle = 0;
      this.drifting = false;
      this.driftDir = 0;
      this.nitro = 100;
      this.nitroActive = false;
      this.hull = this.def.armor;
      this.maxHull = this.def.armor;
      this.shieldTimer = 0;
      this.stunTimer = 0;
      this.wreckTimer = 0;

      // La parrilla está justo antes de la meta: al cruzarla por primera vez empieza la vuelta 1.
      this.lap = tNorm > 0.5 ? 0 : 1;
      this.progressT = tNorm;
      this.prevProgressT = tNorm;
      this.totalProgress = (this.lap - 1) + tNorm;
      this.wreckSpin = 0;
      this.finished = false;
      this.finishTime = null;

      this.slots = [null, null, null];
      this.selectedSlot = 0;
      this.aiLaneOffset = lane;
      this.aiTargetTimer = 0;
      this.aiFireCooldown = 1.5 + gridIndex * 0.6;

      this.syncVisual();
    }

    givePowerup(power = null) {
      const chosen = power || POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
      let targetIdx = this.slots.findIndex((s) => s === null);
      if (targetIdx === -1) targetIdx = this.selectedSlot;
      this.slots[targetIdx] = { ...chosen };
      if (this.isPlayer) {
        playTone(680, "sine", 0.12, 0.08, 980);
        setStatus(`¡POTENCIADOR: ${chosen.name}!`, 1.5);
        updatePowerupHud();
      }
    }

    useSelectedSlot(reverseFire = false) {
      if (this.wreckTimer > 0) return;
      const p = this.slots[this.selectedSlot];
      if (!p) {
        if (this.isPlayer) setStatus("RANURA VACÍA", 0.9);
        return;
      }
      this.slots[this.selectedSlot] = null;
      if (this.isPlayer) updatePowerupHud();

      const forward = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
      const dir = reverseFire ? forward.clone().negate() : forward;

      if (p.id === "nitro") {
        this.nitro = Math.min(100, this.nitro + 55);
        this.nitroActive = true;
        this.speed = Math.max(this.speed + 18, this.def.topSpeed * 1.25);
        if (this.isPlayer) {
          addFans(120);
          playTone(320, "sawtooth", 0.25, 0.1, 880);
          setStatus("¡NITRO+ SOBRECARGA!", 1.5);
        }
      } else if (p.id === "barge") {
        spawnParticles(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xffbe0b, 26, 1.3);
        if (this.isPlayer) {
          playTone(140, "square", 0.25, 0.12, 55);
          screenShake = Math.max(screenShake, 0.45);
          setStatus("¡ONDA BARGE!", 1.4);
        }
        racers.forEach((other) => {
          if (other === this || other.wreckTimer > 0) return;
          const diff = other.pos.clone().sub(this.pos);
          diff.y = 0;
          if (diff.length() < 14) {
            diff.normalize();
            other.vel.addScaledVector(diff, 38);
            other.applyDamage(28, this);
          }
        });
      } else if (p.id === "shield") {
        this.shieldTimer = 7.5;
        if (this.isPlayer) {
          playTone(520, "triangle", 0.22, 0.1, 780);
          setStatus("¡ESCUDO ENERGÉTICO ACTIVO!", 1.6);
        }
      } else if (p.id === "repair") {
        this.hull = Math.min(this.maxHull, this.hull + this.maxHull * 0.45);
        spawnParticles(this.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x00f59b, 14, 0.8);
        if (this.isPlayer) {
          playTone(440, "sine", 0.2, 0.09, 660);
          setStatus("¡CASCO REPARADO!", 1.4);
        }
      } else if (p.id === "mine") {
        const minePos = this.pos.clone().addScaledVector(forward, -3.5);
        minePos.y += 0.35;
        const mMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.1, 0.45, 14),
          new THREE.MeshBasicMaterial({ color: 0x9d4edd })
        );
        mMesh.position.copy(minePos);
        scene.add(mMesh);
        mines.push({ pos: minePos, mesh: mMesh, owner: this, life: 18 });
        if (this.isPlayer) {
          playTone(260, "triangle", 0.14, 0.08, 120);
          setStatus("¡MINA DESPLEGADA!", 1.2);
        }
      } else if (p.id === "bolt") {
        for (let b = -1; b <= 1; b++) {
          const spreadAngle = this.heading + (reverseFire ? Math.PI : 0) + b * 0.11;
          const bDir = new THREE.Vector3(Math.sin(spreadAngle), 0, Math.cos(spreadAngle));
          const pMesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xff5400 })
          );
          pMesh.position.copy(this.pos).add(new THREE.Vector3(0, 1.1, 0)).addScaledVector(bDir, 3);
          scene.add(pMesh);
          projectiles.push({
            kind: "bolt",
            pos: pMesh.position,
            vel: bDir.multiplyScalar(145),
            mesh: pMesh,
            owner: this,
            target: null,
            damage: 22,
            life: 1.5
          });
        }
        if (this.isPlayer) playTone(760, "sawtooth", 0.16, 0.09, 280);
      } else if (p.id === "shunt") {
        const target = !reverseFire ? findBestTarget(this) : null;
        const pMesh = new THREE.Mesh(
          new THREE.ConeGeometry(0.42, 1.8, 10),
          new THREE.MeshBasicMaterial({ color: 0xff1e7a })
        );
        pMesh.rotation.x = Math.PI / 2;
        const startPos = this.pos.clone().add(new THREE.Vector3(0, 1.15, 0)).addScaledVector(dir, 3.2);
        pMesh.position.copy(startPos);
        pMesh.lookAt(startPos.clone().add(dir));
        scene.add(pMesh);
        projectiles.push({
          kind: "shunt",
          pos: pMesh.position,
          vel: dir.clone().multiplyScalar(130),
          mesh: pMesh,
          owner: this,
          target,
          damage: 45,
          life: 2.6
        });
        if (this.isPlayer) {
          playTone(920, "sawtooth", 0.22, 0.1, 420);
          setStatus(target ? `¡SHUNT FIJADO EN ${target.def.name}!` : "¡SHUNT LANZADO!", 1.4);
        }
      }
    }

    applyDamage(amount, attacker) {
      if (this.shieldTimer > 0) {
        this.shieldTimer = Math.max(0, this.shieldTimer - amount * 0.04);
        spawnParticles(this.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0x00f59b, 10, 0.9);
        return;
      }
      this.hull -= amount;
      this.stunTimer = Math.max(this.stunTimer, 0.25);
      spawnParticles(this.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xff1e7a, 14, 1.0);

      if (this.isPlayer) {
        screenShake = Math.max(screenShake, 0.42);
        playTone(130, "sawtooth", 0.2, 0.11, 55);
      }

      if (this.hull <= 0 && this.wreckTimer <= 0) {
        this.hull = 0;
        this.wreckTimer = 1.6;
        this.vy = 16;
        this.speed *= 0.35;
        spawnParticles(this.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xffbe0b, 34, 1.6);
        if (attacker && attacker.isPlayer) {
          addFans(400);
          addKillFeed(`💥 ¡DESTROZASTE A ${this.def.name}! (+400 FANS)`);
          playTone(220, "square", 0.35, 0.12, 65);
        } else {
          addKillFeed(`💥 ${this.def.name} DESTROZADO`);
        }
      }
    }

    updateProgress() {
      // Buscar punto más cercano sobre la curva
      let bestT = this.progressT;
      let bestDist = Infinity;
      const searchCenter = this.progressT;
      for (let i = -25; i <= 25; i++) {
        const cand = ((searchCenter + i / 200) % 1 + 1) % 1;
        const p = trackCurve.getPointAt(cand);
        const dx = p.x - this.pos.x;
        const dz = p.z - this.pos.z;
        const dist = dx * dx + dz * dz;
        if (dist < bestDist) {
          bestDist = dist;
          bestT = cand;
        }
      }
      if (bestDist > 2600) {
        for (let i = 0; i < 120; i++) {
          const cand = i / 120;
          const p = trackCurve.getPointAt(cand);
          const dx = p.x - this.pos.x;
          const dz = p.z - this.pos.z;
          const dist = dx * dx + dz * dz;
          if (dist < bestDist) {
            bestDist = dist;
            bestT = cand;
          }
        }
      }

      let delta = bestT - this.progressT;
      if (delta < -0.5) delta += 1;
      if (delta > 0.5) delta -= 1;

      // Cruzar la meta hacia atrás resta la vuelta (evita sumar vueltas yendo y viniendo).
      if (this.progressT < 0.15 && bestT > 0.85 && delta < 0) {
        this.lap--;
      } else if (this.progressT > 0.85 && bestT < 0.15 && delta > 0) {
        this.lap++;
        if (this.isPlayer) {
          if (this.lap >= 1 && this.lap <= TOTAL_LAPS) {
            setStatus(`¡VUELTA ${this.lap}/${TOTAL_LAPS}!`, 1.8);
            playTone(587, "triangle", 0.22, 0.09, 880);
          }
        }
        if (this.lap > TOTAL_LAPS && !this.finished) {
          this.finished = true;
          this.finishTime = raceTime;
          if (this.isPlayer) {
            finishRace();
          }
        }
      }

      this.progressT = bestT;
      this.totalProgress = (this.lap - 1) + this.progressT;
    }

    update(dt) {
      if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);

      if (this.wreckTimer > 0) {
        this.wreckTimer -= dt;
        this.vy -= 28 * dt;
        this.pos.y += this.vy * dt;
        // Antes la vuelta de campana se borraba en syncVisual(); ahora se acumula aparte.
        this.wreckSpin += dt;
        if (this.wreckTimer <= 0) {
          this.wreckTimer = 0;
          this.wreckSpin = 0;
          this.hull = this.maxHull;
          const pt = trackCurve.getPointAt(this.progressT);
          const tan = trackCurve.getTangentAt(this.progressT);
          this.pos.set(pt.x, pt.y, pt.z);
          this.heading = Math.atan2(tan.x, tan.z); // reaparece mirando hacia delante
          this.vel.set(0, 0, 0);
          this.vy = 0;
          this.grounded = true;
          this.drifting = false;
          this.nitroActive = false;
          this.speed = this.def.topSpeed * 0.6;
        }
        this.syncVisual();
        return;
      }

      let gas = 0;
      let brake = 0;
      let steer = 0;
      let wantDrift = false;
      let wantNitro = false;

      if (this.isPlayer) {
        if (keys["KeyW"] || keys["ArrowUp"] || touchState.gas) gas = 1;
        if (keys["KeyS"] || keys["ArrowDown"] || touchState.brake) brake = 1;
        if (keys["KeyA"] || keys["ArrowLeft"] || touchState.left) steer += 1;
        if (keys["KeyD"] || keys["ArrowRight"] || touchState.right) steer -= 1;
        // El HUD y el menú dicen "Shift = Nitro" y "C / V = Derrape"
        wantDrift = Boolean(keys["KeyC"] || keys["KeyV"] || touchState.drift);
        wantNitro = Boolean(keys["ShiftLeft"] || keys["ShiftRight"] || keys["KeyE"] || keys["KeyN"] || touchState.nitro);
      } else {
        // IA competitiva
        this.aiTargetTimer -= dt;
        if (this.aiTargetTimer <= 0) {
          this.aiTargetTimer = 1.2 + Math.random() * 1.8;
          this.aiLaneOffset = (Math.random() - 0.5) * (TRACK_WIDTH * 0.62);
        }
        const lookT = (this.progressT + 0.032) % 1;
        const targetPt = trackCurve.getPointAt(lookT);
        const targetTan = trackCurve.getTangentAt(lookT).normalize();
        const targetRight = new THREE.Vector3().crossVectors(targetTan, new THREE.Vector3(0, 1, 0)).normalize();
        const goal = targetPt.clone().addScaledVector(targetRight, this.aiLaneOffset);

        const toGoalX = goal.x - this.pos.x;
        const toGoalZ = goal.z - this.pos.z;
        const desiredHeading = Math.atan2(toGoalX, toGoalZ);
        let diff = desiredHeading - this.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        steer = THREE.MathUtils.clamp(diff * 2.2, -1, 1);
        gas = 1;
        wantDrift = Math.abs(diff) > 0.45 && this.speed > 45;
        if (this.nitro > 45 && Math.abs(diff) < 0.2) wantNitro = Math.random() < 0.04;

        this.aiFireCooldown -= dt;
        if (this.aiFireCooldown <= 0 && this.slots.some((s) => s !== null)) {
          const idx = this.slots.findIndex((s) => s !== null);
          if (idx !== -1) {
            this.selectedSlot = idx;
            this.useSelectedSlot(false);
            this.aiFireCooldown = 2.6 + Math.random() * 2.5;
          }
        }
      }

      // Nitro
      if (wantNitro && this.nitro > 3 && gas > 0) {
        this.nitroActive = true;
        this.nitro = Math.max(0, this.nitro - 26 * dt);
      } else {
        this.nitroActive = false;
        this.nitro = Math.min(100, this.nitro + (this.drifting ? 15 : 6.5) * dt);
      }

      const maxSpd = this.def.topSpeed * (this.nitroActive ? 1.24 : 1.0);
      if (gas > 0) {
        this.speed += this.def.accel * (this.nitroActive ? 1.35 : 1.0) * dt;
      } else if (brake > 0) {
        this.speed -= 68 * dt;
      } else {
        this.speed *= Math.pow(0.45, dt);
      }
      this.speed = THREE.MathUtils.clamp(this.speed, -22, maxSpd);

      // Derrape
      const movingFast = Math.abs(this.speed) > 22;
      if (wantDrift && Math.abs(steer) > 0.1 && movingFast) {
        if (!this.drifting) {
          this.drifting = true;
          this.driftDir = Math.sign(steer);
        }
      } else {
        if (this.drifting && this.isPlayer) {
          addFans(65);
        }
        this.drifting = false;
        this.driftDir = 0;
      }

      const turnRate = (this.drifting ? 2.55 : 1.95) * this.def.handling * (this.speed < 0 ? -0.7 : 1);
      const effectiveSteer = this.drifting ? steer * 0.65 + this.driftDir * 0.45 : steer;
      this.heading += effectiveSteer * turnRate * dt;
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, steer * 0.42, 12 * dt);

      const forward = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
      const desiredVel = forward.clone().multiplyScalar(this.speed);
      const lateralGrip = this.drifting ? 3.2 * this.def.drift : 9.5 * this.def.handling;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, desiredVel.x, Math.min(1, lateralGrip * dt));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, desiredVel.z, Math.min(1, lateralGrip * dt));

      if (this.drifting && this.isPlayer && Math.random() < 0.45) {
        spawnParticles(this.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), this.paintHex, 2, 0.35);
      }

      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;

      // Altura del circuito y rampas
      this.updateProgress();
      const roadPt = trackCurve.getPointAt(this.progressT);
      let floorY = roadPt.y;

      for (const r of ramps) {
        if (this.pos.distanceTo(r.pos) < 5.5 && this.grounded && this.speed > 35) {
          this.vy = 11.5 + this.speed * 0.08;
          this.grounded = false;
          if (this.isPlayer) {
            addFans(150);
            setStatus("¡SALTO EN RAMPA! +150 FANS", 1.5);
            playTone(420, "sine", 0.25, 0.09, 760);
          }
          break;
        }
      }

      if (!this.grounded) {
        this.vy -= 26 * dt;
        this.pos.y += this.vy * dt;
        if (this.pos.y <= floorY) {
          this.pos.y = floorY;
          this.vy = 0;
          this.grounded = true;
        }
      } else {
        this.pos.y = THREE.MathUtils.lerp(this.pos.y, floorY, 16 * dt);
      }

      // Límites laterales de la pista
      const roadTan = trackCurve.getTangentAt(this.progressT).normalize();
      const roadRight = new THREE.Vector3().crossVectors(roadTan, new THREE.Vector3(0, 1, 0)).normalize();
      const rel = this.pos.clone().sub(roadPt);
      const latDist = rel.dot(roadRight);
      const maxLat = TRACK_WIDTH * 0.5 - 1.3;
      if (Math.abs(latDist) > maxLat) {
        const sign = Math.sign(latDist);
        const clamped = roadPt.clone().addScaledVector(roadRight, sign * maxLat);
        this.pos.x = clamped.x;
        this.pos.z = clamped.z;
        this.vel.addScaledVector(roadRight, -sign * 14);
        this.speed *= 0.88;
        if (this.isPlayer && Math.abs(this.speed) > 25) {
          screenShake = Math.max(screenShake, 0.16);
        }
      }

      // Recoger potenciadores
      for (const node of pickupNodes) {
        if (node.cooldown > 0) continue;
        if (this.pos.distanceTo(node.pos) < 3.4) {
          node.cooldown = 5.0;
          node.mesh.visible = false;
          this.givePowerup();
          break;
        }
      }

      this.syncVisual();
    }

    syncVisual() {
      this.visual.group.position.copy(this.pos);
      this.visual.group.rotation.set(
        this.grounded ? 0 : THREE.MathUtils.clamp(-this.vy * 0.025, -0.35, 0.35),
        this.heading + (this.drifting ? this.driftDir * 0.24 : 0),
        -this.steerAngle * 0.22
      );
      if (this.wreckTimer > 0) {
        this.visual.group.rotation.x += this.wreckSpin * 5;
        this.visual.group.rotation.z += this.wreckSpin * 9;
      }

      this.visual.leftFlame.visible = this.nitroActive;
      this.visual.rightFlame.visible = this.nitroActive;
      this.visual.shieldMesh.visible = this.shieldTimer > 0;
      if (this.shieldTimer > 0) {
        this.visual.shieldMesh.rotation.y += 0.08;
      }

      const spin = this.speed * 0.05;
      this.visual.wheels.forEach((w) => {
        w.wMesh.rotation.x += spin;
        if (w.isFront) {
          w.pivot.rotation.y = this.steerAngle;
        }
      });
    }
  }

  function addFans(basePoints) {
    fans += Math.round(basePoints * combo);
    combo = Math.min(8, combo + 1);
    comboTimer = 4.2;
  }

  function findBestTarget(shooter) {
    let best = null;
    let bestScore = Infinity;
    const fwd = new THREE.Vector3(Math.sin(shooter.heading), 0, Math.cos(shooter.heading));
    racers.forEach((r) => {
      if (r === shooter || r.wreckTimer > 0) return;
      const toR = r.pos.clone().sub(shooter.pos);
      toR.y = 0;
      const dist = toR.length();
      if (dist > 115 || dist < 3) return;
      const dir = toR.clone().normalize();
      const dot = fwd.dot(dir);
      if (dot > 0.45) {
        const score = dist * (1.4 - dot);
        if (score < bestScore) {
          bestScore = score;
          best = r;
        }
      }
    });
    return best;
  }

  // Crear 6 corredores (1 jugador + 5 IA)
  const racers = [];
  function initRacers() {
    racers.forEach((r) => scene.remove(r.visual.group));
    racers.length = 0;

    const playerDef = VEHICLES[selectedVehicleIdx];
    racers.push(new Racer(playerDef, selectedPaintHex, true, 0));

    let aiIdx = 0;
    for (let i = 0; i < VEHICLES.length && racers.length < 6; i++) {
      if (i === selectedVehicleIdx) continue;
      const vDef = VEHICLES[i];
      racers.push(new Racer(vDef, vDef.color, false, ++aiIdx));
    }
  }

  // Controles de entrada
  const keys = {};
  const touchState = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (gameState === "race") {
      if (e.code === "Digit1") selectSlot(0);
      if (e.code === "Digit2") selectSlot(1);
      if (e.code === "Digit3") selectSlot(2);
      if (e.code === "KeyQ") selectSlot((racers[0].selectedSlot + 1) % 3);
      if (e.code === "Space") {
        e.preventDefault();
        const rev = Boolean(keys["KeyS"] || keys["ArrowDown"]);
        racers[0].useSelectedSlot(rev);
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  function bindTouch(id, prop) {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (e) => { e.preventDefault(); touchState[prop] = true; };
    const off = (e) => { e.preventDefault(); touchState[prop] = false; };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointerleave", off);
    el.addEventListener("pointercancel", off);
  }
  bindTouch("touchLeft", "left");
  bindTouch("touchRight", "right");
  bindTouch("touchGas", "gas");
  bindTouch("touchBrake", "brake");
  bindTouch("touchDrift", "drift");
  bindTouch("touchNitro", "nitro");

  function selectSlot(idx) {
    if (!racers[0]) return;
    racers[0].selectedSlot = idx;
    updatePowerupHud();
  }

  document.querySelectorAll(".slot").forEach((el) => {
    el.addEventListener("click", () => selectSlot(Number(el.dataset.slot)));
  });

  document.getElementById("fireBtn").addEventListener("click", () => {
    if (gameState === "race" && racers[0]) {
      racers[0].useSelectedSlot(false);
    }
  });

  // UI del menú / garaje
  const vehicleGrid = document.getElementById("vehicleGrid");
  const colorSwatches = document.getElementById("colorSwatches");

  function renderGarageUI() {
    vehicleGrid.innerHTML = "";
    VEHICLES.forEach((v, idx) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "vehicle-card" + (idx === selectedVehicleIdx ? " selected" : "");
      card.innerHTML = `
        <div class="v-top">
          <span class="v-name">${v.name}</span>
          <span class="v-tag">${v.tag}</span>
        </div>
        <div class="v-desc">${v.desc}</div>
        <div class="stat-row"><span>VELOCIDAD</span><div class="stat-bar"><i style="width:${Math.min(100, (v.topSpeed / 86) * 100)}%"></i></div></div>
        <div class="stat-row"><span>ACEL.</span><div class="stat-bar"><i style="width:${Math.min(100, (v.accel / 62) * 100)}%"></i></div></div>
        <div class="stat-row"><span>DERRAPE</span><div class="stat-bar"><i style="width:${Math.min(100, (v.drift / 1.3) * 100)}%"></i></div></div>
        <div class="stat-row"><span>BLINDAJE</span><div class="stat-bar"><i style="width:${Math.min(100, (v.armor / 170) * 100)}%"></i></div></div>
      `;
      card.addEventListener("click", () => {
        selectedVehicleIdx = idx;
        selectedPaintHex = v.color;
        renderGarageUI();
        rebuildShowcaseCar();
      });
      vehicleGrid.appendChild(card);
    });

    colorSwatches.innerHTML = "";
    PAINT_COLORS.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-swatch" + (selectedPaintHex === c.hex ? " active" : "");
      btn.style.backgroundColor = c.css;
      btn.style.color = c.css;
      btn.title = c.name;
      btn.addEventListener("click", () => {
        selectedPaintHex = c.hex;
        renderGarageUI();
        rebuildShowcaseCar();
      });
      colorSwatches.appendChild(btn);
    });
  }

  // Plataforma giratoria 3D en el menú
  const showcaseGroup = new THREE.Group();
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(3.6, 3.9, 0.25, 32),
    new THREE.MeshStandardMaterial({ color: 0x0d1428, metalness: 0.8, roughness: 0.25 })
  );
  pad.position.y = -0.15;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.45, 3.65, 36),
    new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.01;
  showcaseGroup.add(pad, ring);
  scene.add(showcaseGroup);

  let currentShowcaseCar = null;
  function rebuildShowcaseCar() {
    if (currentShowcaseCar) showcaseGroup.remove(currentShowcaseCar.group);
    currentShowcaseCar = buildCarMesh(VEHICLES[selectedVehicleIdx], selectedPaintHex, true);
    showcaseGroup.add(currentShowcaseCar.group);
  }

  renderGarageUI();
  rebuildShowcaseCar();

  function updatePowerupHud() {
    const p = racers[0];
    if (!p) return;
    for (let i = 0; i < 3; i++) {
      const slotEl = document.querySelector(`.slot[data-slot="${i}"]`);
      const iconEl = document.getElementById(`slotIcon${i}`);
      const nameEl = document.getElementById(`slotName${i}`);
      const item = p.slots[i];
      if (item) {
        slotEl.classList.add("has-power");
        iconEl.textContent = item.icon;
        nameEl.textContent = item.name;
      } else {
        slotEl.classList.remove("has-power");
        iconEl.textContent = "-";
        nameEl.textContent = "VACÍO";
      }
      slotEl.style.outline = p.selectedSlot === i ? "2px solid var(--cyan)" : "none";
    }
  }

  function formatTime(sec) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${rem.toFixed(1).padStart(4, "0")}`;
  }

  function setTouchHud(visible) {
    // El CSS decide si se muestra (móvil / pantalla táctil); antes nunca se quitaba .hidden.
    document.getElementById("touchHud").classList.toggle("hidden", !visible);
  }

  function startRace() {
    // Quitar el foco del botón: si no, ESPACIO (disparar) volvía a "pulsar" INICIAR CARRERA.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    // Limpiar proyectiles, minas y partículas de la carrera anterior
    projectiles.forEach((p) => scene.remove(p.mesh));
    mines.forEach((m) => scene.remove(m.mesh));
    particles.forEach((p) => scene.remove(p.mesh));
    projectiles.length = 0;
    mines.length = 0;
    particles.length = 0;
    pickupNodes.forEach((n) => { n.cooldown = 0; n.mesh.visible = true; });
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    gameState = "race";
    raceTime = 0;
    fans = 0;
    combo = 1;
    comboTimer = 0;
    showcaseGroup.visible = false;

    document.getElementById("menuOverlay").classList.add("hidden");
    document.getElementById("endOverlay").classList.add("hidden");
    document.getElementById("hud").classList.remove("hidden");
    document.getElementById("powerupHud").classList.remove("hidden");
    setTouchHud(true);

    initRacers();
    racers[0].givePowerup(POWERUPS[0]); // Shunt inicial para acción inmediata
    updatePowerupHud();
    startEngineAudio();
    startSynthLoop();
    setStatus("¡A CORRER! RECOGE POTENCIADORES", 2.0);
  }

  function finishRace() {
    gameState = "end";
    stopSynthLoop();
    stopEngineAudio(); // antes el motor seguía sonando en la pantalla final
    setTouchHud(false);
    document.getElementById("hud").classList.add("hidden");
    document.getElementById("powerupHud").classList.add("hidden");
    document.getElementById("lockReticle").classList.add("hidden");
    document.getElementById("endOverlay").classList.remove("hidden");

    const sorted = getStandings();
    const playerRank = sorted.findIndex((r) => r.isPlayer) + 1;
    const ordinals = ["1°", "2°", "3°", "4°", "5°", "6°"];
    document.getElementById("endTitle").textContent = `¡${ordinals[playerRank - 1] || playerRank + "°"} LUGAR!`;
    document.getElementById("endSummary").textContent =
      `Tiempo: ${formatTime(raceTime)} · Fans acumulados: ${fans.toLocaleString()}`;

    const listEl = document.getElementById("standingsList");
    listEl.innerHTML = "";
    sorted.forEach((r, idx) => {
      const row = document.createElement("div");
      row.className = "standing-row" + (r.isPlayer ? " player-row" : "");
      const timeStr = r.finishTime != null ? formatTime(r.finishTime) : `Vuelta ${THREE.MathUtils.clamp(r.lap, 1, TOTAL_LAPS)}/${TOTAL_LAPS}`;
      row.innerHTML = `<span>#${idx + 1} ${r.def.name}</span><span>${timeStr}</span>`;
      listEl.appendChild(row);
    });
  }

  function openGarage() {
    gameState = "menu";
    stopSynthLoop();
    stopEngineAudio(); // antes el motor seguía sonando en el garaje
    setTouchHud(false);
    // Volver al garaje a mitad de carrera dejaba los coches y disparos en la escena
    racers.forEach((r) => scene.remove(r.visual.group));
    racers.length = 0;
    showcaseGroup.visible = true;
    rebuildShowcaseCar();
    document.getElementById("hud").classList.add("hidden");
    document.getElementById("powerupHud").classList.add("hidden");
    document.getElementById("lockReticle").classList.add("hidden");
    document.getElementById("endOverlay").classList.add("hidden");
    document.getElementById("menuOverlay").classList.remove("hidden");
  }

  function getStandings() {
    return [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  function toggleAudio() {
    audioEnabled = !audioEnabled;
    const label = audioEnabled ? "🔊 SFX" : "🔇 MUTE";
    const menuLabel = audioEnabled ? "🔊 Audio: ON" : "🔇 Audio: OFF";
    document.getElementById("audioToggleBtn").textContent = label;
    document.getElementById("menuAudioBtn").textContent = menuLabel;
    if (audioEnabled && gameState === "race") {
      startEngineAudio();
      startSynthLoop();
    } else {
      stopSynthLoop();
      stopEngineAudio();
    }
  }

  document.getElementById("playBtn").addEventListener("click", startRace);
  document.getElementById("rematchBtn").addEventListener("click", startRace);
  document.getElementById("backGarageBtn").addEventListener("click", openGarage);
  document.getElementById("garageBtn").addEventListener("click", openGarage);
  document.getElementById("audioToggleBtn").addEventListener("click", toggleAudio);
  document.getElementById("menuAudioBtn").addEventListener("click", toggleAudio);

  // Minimapa
  const minimapCanvas = document.getElementById("minimapCanvas");
  const mmCtx = minimapCanvas.getContext("2d");

  function drawMinimap() {
    mmCtx.clearRect(0, 0, 124, 124);
    const scale = 0.24;
    const cx = 56;
    const cy = 62;

    mmCtx.strokeStyle = "rgba(0, 240, 255, 0.45)";
    mmCtx.lineWidth = 3;
    mmCtx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const p = trackCurve.getPointAt(i / 80);
      const mx = cx + p.x * scale;
      const my = cy + p.z * scale;
      if (i === 0) mmCtx.moveTo(mx, my);
      else mmCtx.lineTo(mx, my);
    }
    mmCtx.closePath();
    mmCtx.stroke();

    racers.forEach((r) => {
      const mx = cx + r.pos.x * scale;
      const my = cy + r.pos.z * scale;
      mmCtx.fillStyle = r.isPlayer ? "#ffbe0b" : "#ff1e7a";
      mmCtx.beginPath();
      mmCtx.arc(mx, my, r.isPlayer ? 4.2 : 3.0, 0, Math.PI * 2);
      mmCtx.fill();
    });
  }

  // Retícula 3D proyectada a pantalla
  const reticleEl = document.getElementById("lockReticle");
  function updateLockReticle() {
    const player = racers[0];
    if (!player || gameState !== "race") {
      reticleEl.classList.add("hidden");
      return;
    }
    const target = findBestTarget(player);
    if (!target) {
      reticleEl.classList.add("hidden");
      return;
    }
    const worldPt = target.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
    const proj = worldPt.project(camera);
    if (proj.z > 1) {
      reticleEl.classList.add("hidden");
      return;
    }
    const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
    reticleEl.style.left = `${sx}px`;
    reticleEl.style.top = `${sy}px`;
    reticleEl.classList.remove("hidden");
  }

  // Bucle principal
  let lastTime = performance.now();
  const camPosCurrent = new THREE.Vector3(0, 12, 24);
  const camLookCurrent = new THREE.Vector3(0, 1, 0);

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Cajas de potenciadores rotando y recargando
    pickupNodes.forEach((node) => {
      if (node.cooldown > 0) {
        node.cooldown -= dt;
        if (node.cooldown <= 0) {
          node.cooldown = 0;
          node.mesh.visible = true;
        }
      } else {
        node.mesh.rotation.y += 2.2 * dt;
        node.mesh.position.y = node.pos.y + Math.sin(now * 0.004 + node.t * 20) * 0.25;
      }
    });

    // Proyectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.life -= dt;
      if (pr.kind === "shunt" && pr.target && pr.target.wreckTimer <= 0) {
        const desired = pr.target.pos.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(pr.pos).normalize().multiplyScalar(135);
        pr.vel.lerp(desired, Math.min(1, 8.5 * dt));
        pr.mesh.lookAt(pr.pos.clone().add(pr.vel));
      }
      pr.pos.addScaledVector(pr.vel, dt);

      let hit = false;
      for (const r of racers) {
        if (r === pr.owner || r.wreckTimer > 0) continue;
        if (pr.pos.distanceTo(r.pos.clone().add(new THREE.Vector3(0, 1.0, 0))) < 3.1) {
          r.applyDamage(pr.damage, pr.owner);
          r.vel.addScaledVector(pr.vel.clone().normalize(), 18);
          if (pr.owner && pr.owner.isPlayer) addFans(140);
          hit = true;
          break;
        }
      }

      if (hit || pr.life <= 0) {
        scene.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        pr.mesh.material.dispose();
        projectiles.splice(i, 1);
      }
    }

    // Minas
    for (let i = mines.length - 1; i >= 0; i--) {
      const mn = mines[i];
      mn.life -= dt;
      mn.mesh.rotation.y += 3 * dt;
      let triggered = false;
      for (const r of racers) {
        if (r === mn.owner || r.wreckTimer > 0) continue;
        if (r.pos.distanceTo(mn.pos) < 3.4) {
          r.applyDamage(38, mn.owner);
          // vel.y no se usa en la física; el salto va por vy/grounded
          if (r.wreckTimer <= 0) {
            r.vy = 9;
            r.grounded = false;
          }
          if (mn.owner && mn.owner.isPlayer) addFans(180);
          triggered = true;
          break;
        }
      }
      if (triggered || mn.life <= 0) {
        scene.remove(mn.mesh);
        mn.mesh.geometry.dispose();
        mn.mesh.material.dispose();
        mines.splice(i, 1);
      }
    }

    // Partículas
    for (let i = particles.length - 1; i >= 0; i--) {
      const ptc = particles[i];
      ptc.life -= dt;
      ptc.vel.y -= 24 * dt;
      ptc.mesh.position.addScaledVector(ptc.vel, dt);
      ptc.mesh.scale.setScalar(Math.max(0.01, ptc.life * 2));
      if (ptc.life <= 0) {
        scene.remove(ptc.mesh);
        particles.splice(i, 1);
      }
    }

    if (gameState === "menu" || gameState === "end") {
      showcaseGroup.rotation.y += 0.55 * dt;
      const angle = now * 0.00035;
      camera.position.set(Math.sin(angle) * 7.8, 3.1, Math.cos(angle) * 7.8);
      camera.lookAt(0, 0.9, 0);
      cyanPoint.position.set(Math.cos(angle * 2) * 8, 4, Math.sin(angle * 2) * 8);
      pinkPoint.position.set(-Math.cos(angle * 2) * 8, 4, -Math.sin(angle * 2) * 8);
      renderer.render(scene, camera);
      return;
    }

    // Estado de carrera
    raceTime += dt;
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }
    if (statusTimer > 0) {
      statusTimer -= dt;
      if (statusTimer <= 0) statusMessage = "";
    }

    racers.forEach((r) => r.update(dt));

    // Colisiones entre coches
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        if (a.wreckTimer > 0 || b.wreckTimer > 0) continue;
        const diff = b.pos.clone().sub(a.pos);
        diff.y = 0;
        const dist = diff.length();
        const minDist = 2.55;
        if (dist > 0.001 && dist < minDist) {
          const n = diff.normalize();
          const overlap = (minDist - dist) * 0.5;
          a.pos.addScaledVector(n, -overlap);
          b.pos.addScaledVector(n, overlap);

          const relSpeed = a.vel.clone().sub(b.vel).length();
          if (relSpeed > 18) {
            const impact = relSpeed * 0.45;
            a.vel.addScaledVector(n, -impact * (b.def.weight / a.def.weight));
            b.vel.addScaledVector(n, impact * (a.def.weight / b.def.weight));
            if (a.isPlayer && a.def.weight >= b.def.weight) {
              b.applyDamage(14, a);
              addFans(75);
            } else if (b.isPlayer && b.def.weight >= a.def.weight) {
              a.applyDamage(14, b);
              addFans(75);
            }
          }
        }
      }
    }

    const player = racers[0];
    const fwd = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
    const targetCamPos = player.pos
      .clone()
      .addScaledVector(fwd, -9.2)
      .add(new THREE.Vector3(0, 4.1, 0));

    if (screenShake > 0) {
      screenShake = Math.max(0, screenShake - dt * 1.8);
      targetCamPos.x += (Math.random() - 0.5) * screenShake * 2.2;
      targetCamPos.y += (Math.random() - 0.5) * screenShake * 1.6;
    }

    camPosCurrent.lerp(targetCamPos, Math.min(1, 10 * dt));
    const targetLook = player.pos.clone().addScaledVector(fwd, 9).add(new THREE.Vector3(0, 1.3, 0));
    camLookCurrent.lerp(targetLook, Math.min(1, 14 * dt));

    camera.position.copy(camPosCurrent);
    camera.lookAt(camLookCurrent);

    const targetFov = 68 + Math.max(0, (Math.abs(player.speed) - 45) * 0.35) + (player.nitroActive ? 9 : 0);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 8 * dt);
    camera.updateProjectionMatrix();

    cyanPoint.position.copy(player.pos).add(new THREE.Vector3(0, 6, 0));
    pinkPoint.position.copy(player.pos).addScaledVector(fwd, 12).add(new THREE.Vector3(0, 4, 0));

    // Actualizar HUD
    const standings = getStandings();
    const posRank = standings.findIndex((r) => r.isPlayer) + 1;
    document.getElementById("posVal").textContent = posRank;
    document.getElementById("posTotal").textContent = `/${racers.length}`;
    document.getElementById("lapVal").textContent = `${THREE.MathUtils.clamp(player.lap, 1, TOTAL_LAPS)}/${TOTAL_LAPS}`;
    document.getElementById("timeVal").textContent = formatTime(raceTime);
    document.getElementById("fansVal").textContent = fans.toLocaleString();
    document.getElementById("comboVal").textContent = `x${combo}`;
    const hullPct = Math.max(0, Math.round((player.hull / player.maxHull) * 100));
    const hullEl = document.getElementById("hullVal");
    hullEl.textContent = `${hullPct}%`;
    hullEl.style.color = hullPct > 40 ? "var(--emerald)" : "var(--pink)";

    const kmh = Math.round(Math.abs(player.speed) * 2.85);
    document.getElementById("speedVal").textContent = kmh;
    const nitroPct = Math.round(player.nitro);
    document.getElementById("nitroPct").textContent = `${nitroPct}%`;
    document.getElementById("nitroFill").style.width = `${nitroPct}%`;
    document.getElementById("statusBanner").textContent = statusMessage;

    updateEngineAudio(Math.min(1, Math.abs(player.speed) / player.def.topSpeed), player.drifting, player.nitroActive);
    drawMinimap();
    updateLockReticle();

    renderer.render(scene, camera);
  }

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  requestAnimationFrame(animate);
})();