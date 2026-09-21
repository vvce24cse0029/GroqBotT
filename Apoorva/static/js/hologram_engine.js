/**
 * KORTEX.AI - 3D Hologram Projection & Lab Engine
 * Complete WebGL Three.js implementation with procedural multi-part models,
 * exploded view, 11 rendering modes, AI inspector, and smart camera.
 */

class HologramEngine {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.container = null;
        this.animationId = null;

        // Model & Parts
        this.currentModelGroup = null;
        this.modelComponents = []; // Array of { mesh, name, basePos, explodePos, labelEl }
        this.currentObjectData = null;

        // Environment & Holographic Effects
        this.groundGrid = null;
        this.radarSweep = null;
        this.particles = null;
        this.scanPlane = null;
        this.scanY = 0;
        this.scanDirection = 1;

        // State Machine
        this.isExploded = false;
        this.explosionProgress = 0; // 0 to 1
        this.targetExplosionProgress = 0;
        this.currentMode = 'hologram'; // 11 modes
        this.isAutoRotating = true;
        this.isScanning = true;
        this.isPulsing = false;
        this.clock = new THREE.Clock();

        // Mouse / Touch Interaction
        this.isDragging = false;
        this.previousMousePos = { x: 0, y: 0 };
        this.targetRotation = { x: 0.2, y: 0.6 };
        this.currentRotation = { x: 0.2, y: 0.6 };
        this.zoomDistance = 4.8;
        this.targetZoom = 4.8;

        // Labels Container
        this.labelsOverlay = null;
    }

    /**
     * Initializes the WebGL Viewport inside the specified DOM container.
     */
    init(containerId, options = {}) {
        this.container = document.getElementById(containerId);
        if (!this.container) return false;

        // Clear existing canvas
        while (this.container.firstChild) {
            this.container.removeChild(this.container.firstChild);
        }

        const width = this.container.clientWidth || 700;
        const height = this.container.clientHeight || 450;

        // 1. Scene
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x04060a, 0.04);

        // 2. Camera
        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        this.camera.position.set(0, 1.2, this.zoomDistance);

        // 3. Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.3;
        this.container.appendChild(this.renderer.domElement);

        // 4. Labels Overlay for Exploded View
        this.labelsOverlay = document.createElement('div');
        this.labelsOverlay.className = 'hologram-labels-overlay';
        this.container.appendChild(this.labelsOverlay);

        // 5. Lighting Setup
        this.setupLighting();

        // 6. Holographic Environment (Radar Ground, Dust Particles, Scan Laser)
        this.setupHolographicEnvironment();

        // 7. Mouse & Touch Gestures
        this.setupEventListeners();

        // 8. Start Render Loop
        this.animate();

        window.addEventListener('resize', () => this.onResize());
        return true;
    }

    setupLighting() {
        const ambientLight = new THREE.AmbientLight(0x00f5ff, 0.45);
        this.scene.add(ambientLight);

        // Key light (Cyan)
        const cyanLight = new THREE.PointLight(0x00f5ff, 3.5, 25);
        cyanLight.position.set(4, 5, 4);
        this.scene.add(cyanLight);

        // Fill light (Violet)
        const purpleLight = new THREE.PointLight(0x8a2be2, 3.0, 25);
        purpleLight.position.set(-4, -2, 3);
        this.scene.add(purpleLight);

        // Rim light (Bright white-blue from back)
        const rimLight = new THREE.DirectionalLight(0xdff8ff, 1.8);
        rimLight.position.set(0, 6, -6);
        this.scene.add(rimLight);
    }

    setupHolographicEnvironment() {
        // Holographic Ground Circular Grid
        const gridHelper = new THREE.PolarGridHelper(3.8, 16, 8, 64, 0x00f5ff, 0x1a3355);
        gridHelper.position.y = -1.4;
        gridHelper.material.transparent = true;
        gridHelper.material.opacity = 0.45;
        this.scene.add(gridHelper);
        this.groundGrid = gridHelper;

        // Concentric Radar Rings
        const ringGeo = new THREE.RingGeometry(3.6, 3.75, 64);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff, side: THREE.DoubleSide, transparent: true, opacity: 0.35 });
        const outerRing = new THREE.Mesh(ringGeo, ringMat);
        outerRing.rotation.x = Math.PI / 2;
        outerRing.position.y = -1.39;
        this.scene.add(outerRing);

        // Animated Sweeper Beam
        const sweepGeo = new THREE.PlaneGeometry(3.6, 3.6);
        const sweepMat = new THREE.MeshBasicMaterial({
            color: 0x00f5ff,
            transparent: true,
            opacity: 0.12,
            side: THREE.DoubleSide
        });
        this.radarSweep = new THREE.Mesh(sweepGeo, sweepMat);
        this.radarSweep.rotation.x = Math.PI / 2;
        this.radarSweep.position.y = -1.38;
        this.scene.add(this.radarSweep);

        // Floating Dust Nebula Particles
        const pCount = 350;
        const pGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(pCount * 3);
        const colors = new Float32Array(pCount * 3);

        for (let i = 0; i < pCount; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 8;
            positions[i * 3 + 1] = (Math.random() - 0.5) * 6;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 8;

            colors[i * 3] = 0.0;
            colors[i * 3 + 1] = 0.8 + Math.random() * 0.2;
            colors[i * 3 + 2] = 1.0;
        }

        pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const pMat = new THREE.PointsMaterial({
            size: 0.035,
            vertexColors: true,
            transparent: true,
            opacity: 0.75,
            blending: THREE.AdditiveBlending
        });
        this.particles = new THREE.Points(pGeo, pMat);
        this.scene.add(this.particles);

        // Animated Scan Laser Ring
        const scanRingGeo = new THREE.TorusGeometry(2.1, 0.015, 16, 80);
        const scanRingMat = new THREE.MeshBasicMaterial({
            color: 0x00f5ff,
            transparent: true,
            opacity: 0.85
        });
        this.scanPlane = new THREE.Mesh(scanRingGeo, scanRingMat);
        this.scanPlane.rotation.x = Math.PI / 2;
        this.scene.add(this.scanPlane);
    }

    setupEventListeners() {
        if (!this.container) return;

        this.container.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.previousMousePos = { x: e.clientX, y: e.clientY };
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            const dx = e.clientX - this.previousMousePos.x;
            const dy = e.clientY - this.previousMousePos.y;

            this.targetRotation.y += dx * 0.008;
            this.targetRotation.x += dy * 0.008;

            // Clamp vertical rotation
            this.targetRotation.x = Math.max(-1.1, Math.min(1.1, this.targetRotation.x));

            this.previousMousePos = { x: e.clientX, y: e.clientY };
        });

        window.addEventListener('mouseup', () => {
            this.isDragging = false;
        });

        // Touch gesture support
        this.container.addEventListener('touchstart', (e) => {
            if (e.touches.length === 1) {
                this.isDragging = true;
                this.previousMousePos = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }
        });

        window.addEventListener('touchmove', (e) => {
            if (!this.isDragging || e.touches.length !== 1) return;
            const dx = e.touches[0].clientX - this.previousMousePos.x;
            const dy = e.touches[0].clientY - this.previousMousePos.y;

            this.targetRotation.y += dx * 0.01;
            this.targetRotation.x += dy * 0.01;
            this.targetRotation.x = Math.max(-1.1, Math.min(1.1, this.targetRotation.x));

            this.previousMousePos = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        });

        window.addEventListener('touchend', () => {
            this.isDragging = false;
        });

        // Zoom wheel
        this.container.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.targetZoom = Math.max(2.4, Math.min(8.5, this.targetZoom + e.deltaY * 0.004));
        });
    }

    /**
     * Builds and projects a procedural 3D multi-part volumetric model
     * matching the detected object category.
     */
    projectObject(objectData) {
        this.currentObjectData = objectData;
        const category = (objectData.category || 'generic').toLowerCase();

        // Clear previous model & labels
        if (this.currentModelGroup) {
            this.scene.remove(this.currentModelGroup);
        }
        this.modelComponents = [];
        this.clearLabels();
        this.isExploded = false;
        this.explosionProgress = 0;
        this.targetExplosionProgress = 0;

        // Root container for current model
        this.currentModelGroup = new THREE.Group();

        // Construct procedural multi-part mesh based on category
        switch (category) {
            case 'vehicle':
                this.buildVehicleModel();
                break;
            case 'drone':
                this.buildDroneModel();
                break;
            case 'weapon':
                this.buildWeaponModel();
                break;
            case 'spaceship':
                this.buildSpaceshipModel();
                break;
            case 'watch':
                this.buildWatchModel();
                break;
            case 'helmet':
                this.buildHelmetModel();
                break;
            case 'heart':
                this.buildHeartModel();
                break;
            case 'satellite':
                this.buildSatelliteModel();
                break;
            case 'laptop':
                this.buildLaptopModel();
                break;
            case 'robot':
                this.buildRobotModel();
                break;
            case 'electronics':
                this.buildElectronicsModel();
                break;
            case 'furniture':
                this.buildFurnitureModel();
                break;
            case 'sneaker':
                this.buildSneakerModel();
                break;
            case 'headphones':
                this.buildHeadphonesModel();
                break;
            case 'architecture':
                this.buildArchitectureModel();
                break;
            case 'dynamic_ai':
                this.buildDynamicAIModel(objectData);
                break;
            default:
                this.buildDynamicAIModel(objectData);
                break;
        }

        this.scene.add(this.currentModelGroup);

        // Apply current visual mode material
        this.applyVisualMode(this.currentMode);

        // Reset camera focus
        this.resetCamera();

        // Animate entrance scale
        this.currentModelGroup.scale.set(0.01, 0.01, 0.01);
        this.animateEntrance();
    }

    animateEntrance() {
        const startTime = performance.now();
        const duration = 650;
        const animateIn = (time) => {
            const elapsed = time - startTime;
            const progress = Math.min(1, elapsed / duration);
            // Elastic ease out
            const scale = Math.sin(-13 * (progress + 1) * Math.PI / 2) * Math.pow(2, -10 * progress) + 1;
            if (this.currentModelGroup) {
                this.currentModelGroup.scale.set(scale, scale, scale);
            }
            if (progress < 1) requestAnimationFrame(animateIn);
        };
        requestAnimationFrame(animateIn);
    }

    // =========================================================================
    // Multi-Part Procedural 3D Generators with Exploded View Normal Vectors
    // =========================================================================

    registerComponent(mesh, name, explodeVec) {
        mesh.userData.basePos = mesh.position.clone();
        mesh.userData.explodePos = mesh.position.clone().add(explodeVec);
        mesh.userData.componentName = name;
        this.modelComponents.push({
            mesh: mesh,
            name: name,
            basePos: mesh.userData.basePos,
            explodePos: mesh.userData.explodePos
        });
        this.currentModelGroup.add(mesh);
    }

    buildVehicleModel() {
        // 1. Aerodynamic Body Chassis
        const chassisGeo = new THREE.BoxGeometry(1.6, 0.35, 3.2);
        const chassis = new THREE.Mesh(chassisGeo, this.getMaterial());
        chassis.position.set(0, 0, 0);
        this.registerComponent(chassis, 'CHASSIS BODY', new THREE.Vector3(0, 0, 0));

        // 2. Cockpit Glass Canopy
        const canopyGeo = new THREE.ConeGeometry(0.7, 1.2, 5);
        const canopy = new THREE.Mesh(canopyGeo, this.getMaterial());
        canopy.rotation.x = Math.PI / 2;
        canopy.position.set(0, 0.42, 0.2);
        this.registerComponent(canopy, 'COCKPIT CANOPY', new THREE.Vector3(0, 1.2, 0));

        // 3. Engine & Reactor Core
        const engineGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16);
        const engine = new THREE.Mesh(engineGeo, this.getMaterial());
        engine.rotation.z = Math.PI / 2;
        engine.position.set(0, 0.1, -0.9);
        this.registerComponent(engine, 'REACTOR CORE', new THREE.Vector3(0, 0.9, -1.0));

        // 4. Wheels Array
        const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.28, 20);
        wheelGeo.rotateZ(Math.PI / 2);

        const wFL = new THREE.Mesh(wheelGeo, this.getMaterial());
        wFL.position.set(0.95, -0.15, 1.05);
        this.registerComponent(wFL, 'WHEEL (FRONT-L)', new THREE.Vector3(1.3, 0, 0.4));

        const wFR = new THREE.Mesh(wheelGeo, this.getMaterial());
        wFR.position.set(-0.95, -0.15, 1.05);
        this.registerComponent(wFR, 'WHEEL (FRONT-R)', new THREE.Vector3(-1.3, 0, 0.4));

        const wRL = new THREE.Mesh(wheelGeo, this.getMaterial());
        wRL.position.set(0.95, -0.15, -1.05);
        this.registerComponent(wRL, 'WHEEL (REAR-L)', new THREE.Vector3(1.3, 0, -0.4));

        const wRR = new THREE.Mesh(wheelGeo, this.getMaterial());
        wRR.position.set(-0.95, -0.15, -1.05);
        this.registerComponent(wRR, 'WHEEL (REAR-R)', new THREE.Vector3(-1.3, 0, -0.4));

        // 5. Active Aero Spoiler
        const spoilerGeo = new THREE.BoxGeometry(1.5, 0.08, 0.38);
        const spoiler = new THREE.Mesh(spoilerGeo, this.getMaterial());
        spoiler.position.set(0, 0.55, -1.45);
        this.registerComponent(spoiler, 'AERO SPOILER', new THREE.Vector3(0, 1.1, -0.8));

        // 6. Plasma Thruster Nozzles
        const exhaustGeo = new THREE.CylinderGeometry(0.12, 0.18, 0.4, 16);
        exhaustGeo.rotateX(Math.PI / 2);
        const exhaust = new THREE.Mesh(exhaustGeo, this.getMaterial());
        exhaust.position.set(0, 0, -1.65);
        this.registerComponent(exhaust, 'ION THRUSTERS', new THREE.Vector3(0, -0.4, -1.2));
    }

    buildRobotModel() {
        // 1. Torso Reactor Chest
        const torsoGeo = new THREE.BoxGeometry(1.1, 1.2, 0.6);
        const torso = new THREE.Mesh(torsoGeo, this.getMaterial());
        torso.position.set(0, 0.3, 0);
        this.registerComponent(torso, 'CHEST CORE', new THREE.Vector3(0, 0, 0));

        // 2. Head Visor
        const headGeo = new THREE.BoxGeometry(0.55, 0.55, 0.55);
        const head = new THREE.Mesh(headGeo, this.getMaterial());
        head.position.set(0, 1.25, 0);
        this.registerComponent(head, 'SENSOR VISOR', new THREE.Vector3(0, 1.1, 0));

        // 3. Hydraulic Arms
        const armGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.1, 16);
        const armL = new THREE.Mesh(armGeo, this.getMaterial());
        armL.position.set(0.85, 0.2, 0);
        this.registerComponent(armL, 'HYDRAULIC ARM (L)', new THREE.Vector3(1.2, 0.4, 0));

        const armR = new THREE.Mesh(armGeo, this.getMaterial());
        armR.position.set(-0.85, 0.2, 0);
        this.registerComponent(armR, 'HYDRAULIC ARM (R)', new THREE.Vector3(-1.2, 0.4, 0));

        // 4. Bipedal Actuator Legs
        const legGeo = new THREE.CylinderGeometry(0.18, 0.16, 1.4, 16);
        const legL = new THREE.Mesh(legGeo, this.getMaterial());
        legL.position.set(0.35, -1.0, 0);
        this.registerComponent(legL, 'ACTUATOR LEG (L)', new THREE.Vector3(0.6, -0.9, 0));

        const legR = new THREE.Mesh(legGeo, this.getMaterial());
        legR.position.set(-0.35, -1.0, 0);
        this.registerComponent(legR, 'ACTUATOR LEG (R)', new THREE.Vector3(-0.6, -0.9, 0));

        // 5. Back Jet Thruster Pack
        const jetGeo = new THREE.BoxGeometry(0.8, 0.9, 0.35);
        const jet = new THREE.Mesh(jetGeo, this.getMaterial());
        jet.position.set(0, 0.35, -0.48);
        this.registerComponent(jet, 'JET PACK', new THREE.Vector3(0, 0.4, -1.1));
    }

    buildElectronicsModel() {
        // 1. OLED Curved Display
        const screenGeo = new THREE.BoxGeometry(1.2, 2.4, 0.04);
        const screen = new THREE.Mesh(screenGeo, this.getMaterial());
        screen.position.set(0, 0, 0.08);
        this.registerComponent(screen, 'OLED DISPLAY', new THREE.Vector3(0, 0, 0.8));

        // 2. Titanium Unibody Chassis
        const frameGeo = new THREE.BoxGeometry(1.25, 2.45, 0.1);
        const frame = new THREE.Mesh(frameGeo, this.getMaterial());
        frame.position.set(0, 0, 0);
        this.registerComponent(frame, 'TITANIUM FRAME', new THREE.Vector3(0, 0, 0));

        // 3. Neural SoC Board
        const boardGeo = new THREE.BoxGeometry(1.05, 0.9, 0.04);
        const board = new THREE.Mesh(boardGeo, this.getMaterial());
        board.position.set(0, 0.5, -0.02);
        this.registerComponent(board, 'NEURAL SOC BOARD', new THREE.Vector3(0, 0.6, -0.7));

        // 4. Lithium Graphene Battery Cell
        const battGeo = new THREE.BoxGeometry(1.05, 1.1, 0.04);
        const batt = new THREE.Mesh(battGeo, this.getMaterial());
        batt.position.set(0, -0.55, -0.02);
        this.registerComponent(batt, 'GRAPHENE BATTERY', new THREE.Vector3(0, -0.6, -0.7));

        // 5. Multi-Aperture Optics Module
        const lensGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 16);
        lensGeo.rotateX(Math.PI / 2);
        const lens = new THREE.Mesh(lensGeo, this.getMaterial());
        lens.position.set(0.35, 0.8, -0.1);
        this.registerComponent(lens, 'OPTICS SENSOR', new THREE.Vector3(0.5, 0.6, -1.2));
    }

    buildFurnitureModel() {
        // 1. Ergonomic Contoured Seat Base
        const seatGeo = new THREE.BoxGeometry(1.5, 0.22, 1.5);
        const seat = new THREE.Mesh(seatGeo, this.getMaterial());
        seat.position.set(0, 0, 0);
        this.registerComponent(seat, 'SEAT BASE', new THREE.Vector3(0, 0.4, 0));

        // 2. Curved Lumbar Backrest
        const backGeo = new THREE.BoxGeometry(1.35, 1.6, 0.2);
        const back = new THREE.Mesh(backGeo, this.getMaterial());
        back.position.set(0, 0.85, -0.65);
        this.registerComponent(back, 'LUMBAR BACKREST', new THREE.Vector3(0, 1.2, -0.9));

        // 3. Central Hydraulic Piston
        const pistonGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.9, 16);
        const piston = new THREE.Mesh(pistonGeo, this.getMaterial());
        piston.position.set(0, -0.55, 0);
        this.registerComponent(piston, 'HYDRAULIC PISTON', new THREE.Vector3(0, -0.7, 0));

        // 4. Armrests
        const armGeo = new THREE.BoxGeometry(0.2, 0.5, 0.8);
        const armL = new THREE.Mesh(armGeo, this.getMaterial());
        armL.position.set(0.85, 0.35, 0);
        this.registerComponent(armL, '4D ARMREST (L)', new THREE.Vector3(1.1, 0.4, 0));

        const armR = new THREE.Mesh(armGeo, this.getMaterial());
        armR.position.set(-0.85, 0.35, 0);
        this.registerComponent(armR, '4D ARMREST (R)', new THREE.Vector3(-1.1, 0.4, 0));

        // 5. Star Caster Base
        const baseGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.1, 5);
        const base = new THREE.Mesh(baseGeo, this.getMaterial());
        base.position.set(0, -1.05, 0);
        this.registerComponent(base, 'CASTER BASE', new THREE.Vector3(0, -1.2, 0));
    }

    buildSneakerModel() {
        // 1. Traction Rubber Outsole
        const soleGeo = new THREE.BoxGeometry(1.1, 0.18, 2.5);
        const sole = new THREE.Mesh(soleGeo, this.getMaterial());
        sole.position.set(0, -0.4, 0);
        this.registerComponent(sole, 'RUBBER OUTSOLE', new THREE.Vector3(0, -0.7, 0));

        // 2. Cushion Midsole
        const midGeo = new THREE.BoxGeometry(1.15, 0.3, 2.45);
        const mid = new THREE.Mesh(midGeo, this.getMaterial());
        mid.position.set(0, -0.15, 0);
        this.registerComponent(mid, 'CUSHION MIDSOLE', new THREE.Vector3(0, -0.3, 0));

        // 3. Upper Knit Shell
        const upperGeo = new THREE.ConeGeometry(0.65, 2.1, 6);
        upperGeo.rotateX(-Math.PI / 2);
        const upper = new THREE.Mesh(upperGeo, this.getMaterial());
        upper.position.set(0, 0.25, 0.1);
        this.registerComponent(upper, 'ENGINEERED UPPER', new THREE.Vector3(0, 0.6, 0));

        // 4. TPU Lacing Cage
        const cageGeo = new THREE.TorusGeometry(0.55, 0.08, 8, 24);
        cageGeo.rotateY(Math.PI / 2);
        const cage = new THREE.Mesh(cageGeo, this.getMaterial());
        cage.position.set(0, 0.4, 0.1);
        this.registerComponent(cage, 'LACING CAGE', new THREE.Vector3(0, 1.0, 0));

        // 5. Heel Stabilizer
        const heelGeo = new THREE.BoxGeometry(0.9, 0.6, 0.5);
        const heel = new THREE.Mesh(heelGeo, this.getMaterial());
        heel.position.set(0, 0.3, -0.9);
        this.registerComponent(heel, 'HEEL STABILIZER', new THREE.Vector3(0, 0.4, -0.9));
    }

    buildHeadphonesModel() {
        // 1. Arched Headband
        const bandGeo = new THREE.TorusGeometry(1.1, 0.08, 16, 40, Math.PI);
        const band = new THREE.Mesh(bandGeo, this.getMaterial());
        band.position.set(0, 0.4, 0);
        this.registerComponent(band, 'ERGONOMIC HEADBAND', new THREE.Vector3(0, 0.9, 0));

        // 2. Earcups
        const cupGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.35, 24);
        cupGeo.rotateZ(Math.PI / 2);

        const cupL = new THREE.Mesh(cupGeo, this.getMaterial());
        cupL.position.set(1.15, 0, 0);
        this.registerComponent(cupL, 'ACOUSTIC EARCUP (L)', new THREE.Vector3(1.1, 0, 0));

        const cupR = new THREE.Mesh(cupGeo, this.getMaterial());
        cupR.position.set(-1.15, 0, 0);
        this.registerComponent(cupR, 'ACOUSTIC EARCUP (R)', new THREE.Vector3(-1.1, 0, 0));

        // 3. Memory Foam Ear Cushions
        const cushionGeo = new THREE.TorusGeometry(0.45, 0.12, 16, 32);
        cushionGeo.rotateY(Math.PI / 2);

        const cushL = new THREE.Mesh(cushionGeo, this.getMaterial());
        cushL.position.set(0.98, 0, 0);
        this.registerComponent(cushL, 'EAR CUSHION (L)', new THREE.Vector3(0.5, 0, 0));

        const cushR = new THREE.Mesh(cushionGeo, this.getMaterial());
        cushR.position.set(-0.98, 0, 0);
        this.registerComponent(cushR, 'EAR CUSHION (R)', new THREE.Vector3(-0.5, 0, 0));
    }

    buildArchitectureModel() {
        // 1. Podium Base
        const podiumGeo = new THREE.BoxGeometry(2.2, 0.4, 2.2);
        const podium = new THREE.Mesh(podiumGeo, this.getMaterial());
        podium.position.set(0, -1.0, 0);
        this.registerComponent(podium, 'PODIUM FOUNDATION', new THREE.Vector3(0, -0.6, 0));

        // 2. Tower Core
        const coreGeo = new THREE.BoxGeometry(0.9, 2.2, 0.9);
        const core = new THREE.Mesh(coreGeo, this.getMaterial());
        core.position.set(0, 0.3, 0);
        this.registerComponent(core, 'CANTILEVER TOWER', new THREE.Vector3(0, 0, 0));

        // 3. Facade Modules
        const facadeGeo = new THREE.BoxGeometry(1.3, 0.8, 1.3);
        const facade = new THREE.Mesh(facadeGeo, this.getMaterial());
        facade.position.set(0, 0.4, 0);
        this.registerComponent(facade, 'CURTAIN FACADE', new THREE.Vector3(0, 0.7, 0));

        // 4. Spire Antenna
        const spireGeo = new THREE.ConeGeometry(0.12, 1.2, 8);
        const spire = new THREE.Mesh(spireGeo, this.getMaterial());
        spire.position.set(0, 2.0, 0);
        this.registerComponent(spire, 'SPIRE ANTENNA', new THREE.Vector3(0, 1.2, 0));
    }

    buildDroneModel() {
        // 1. Central Core Airframe
        const bodyGeo = new THREE.BoxGeometry(0.85, 0.22, 0.85);
        const body = new THREE.Mesh(bodyGeo, this.getMaterial());
        body.position.set(0, 0, 0);
        this.registerComponent(body, 'CORE AIRFRAME', new THREE.Vector3(0, 0, 0));

        // 2. Diagonal Rotor Arms
        const armGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.4, 12);
        armGeo.rotateZ(Math.PI / 4);
        const arm1 = new THREE.Mesh(armGeo, this.getMaterial());
        arm1.position.set(0, 0, 0);
        arm1.rotation.y = Math.PI / 4;
        this.registerComponent(arm1, 'ROTOR ARMS (ALPHA)', new THREE.Vector3(0, 0.4, 0));

        const arm2 = new THREE.Mesh(armGeo, this.getMaterial());
        arm2.position.set(0, 0, 0);
        arm2.rotation.y = -Math.PI / 4;
        this.registerComponent(arm2, 'ROTOR ARMS (BETA)', new THREE.Vector3(0, 0.4, 0));

        // 3. Four Rotor Discs
        const rotorGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.03, 16);
        const rFL = new THREE.Mesh(rotorGeo, this.getMaterial());
        rFL.position.set(0.75, 0.16, 0.75);
        this.registerComponent(rFL, 'ROTOR DISC (FL)', new THREE.Vector3(1.2, 0.8, 1.2));

        const rFR = new THREE.Mesh(rotorGeo, this.getMaterial());
        rFR.position.set(-0.75, 0.16, 0.75);
        this.registerComponent(rFR, 'ROTOR DISC (FR)', new THREE.Vector3(-1.2, 0.8, 1.2));

        const rRL = new THREE.Mesh(rotorGeo, this.getMaterial());
        rRL.position.set(0.75, 0.16, -0.75);
        this.registerComponent(rRL, 'ROTOR DISC (RL)', new THREE.Vector3(1.2, 0.8, -1.2));

        const rRR = new THREE.Mesh(rotorGeo, this.getMaterial());
        rRR.position.set(-0.75, 0.16, -0.75);
        this.registerComponent(rRR, 'ROTOR DISC (RR)', new THREE.Vector3(-1.2, 0.8, -1.2));

        // 4. Ventral 4K Gimbal Camera Sensor
        const camGeo = new THREE.SphereGeometry(0.2, 16, 16);
        const cam = new THREE.Mesh(camGeo, this.getMaterial());
        cam.position.set(0, -0.22, 0.28);
        this.registerComponent(cam, '4K GIMBAL OPTICS', new THREE.Vector3(0, -0.9, 0.6));

        // 5. Modular Battery Pack
        const battGeo = new THREE.BoxGeometry(0.5, 0.2, 0.55);
        const batt = new THREE.Mesh(battGeo, this.getMaterial());
        batt.position.set(0, 0.18, -0.15);
        this.registerComponent(batt, 'GRAPHENE BATTERY', new THREE.Vector3(0, 0.8, -0.5));
    }

    buildWeaponModel() {
        // 1. High-Frequency Plasma Blade
        const bladeGeo = new THREE.BoxGeometry(0.12, 2.6, 0.32);
        const blade = new THREE.Mesh(bladeGeo, this.getMaterial());
        blade.position.set(0, 0.95, 0);
        this.registerComponent(blade, 'PLASMA BLADE', new THREE.Vector3(0, 1.2, 0));

        // 2. Magnetic Emitter Rails
        const emitterGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.45, 16);
        const emitter = new THREE.Mesh(emitterGeo, this.getMaterial());
        emitter.position.set(0, -0.32, 0);
        this.registerComponent(emitter, 'EMITTER CHAMBER', new THREE.Vector3(0, 0, 0));

        // 3. Tactical Crossguard
        const guardGeo = new THREE.BoxGeometry(1.2, 0.14, 0.28);
        const guard = new THREE.Mesh(guardGeo, this.getMaterial());
        guard.position.set(0, -0.55, 0);
        this.registerComponent(guard, 'TACTICAL CROSSGUARD', new THREE.Vector3(0, -0.4, 0));

        // 4. Ergonomic Hilt Grip
        const hiltGeo = new THREE.CylinderGeometry(0.13, 0.13, 1.05, 16);
        const hilt = new THREE.Mesh(hiltGeo, this.getMaterial());
        hilt.position.set(0, -1.15, 0);
        this.registerComponent(hilt, 'COMPOSITE HILT', new THREE.Vector3(0, -0.8, 0));

        // 5. Pommel Quantum Power Cell
        const pommelGeo = new THREE.SphereGeometry(0.2, 16, 16);
        const pommel = new THREE.Mesh(pommelGeo, this.getMaterial());
        pommel.position.set(0, -1.75, 0);
        this.registerComponent(pommel, 'QUANTUM POWER CELL', new THREE.Vector3(0, -1.4, 0));
    }

    buildSpaceshipModel() {
        // 1. Delta Fuselage Hull
        const hullGeo = new THREE.ConeGeometry(0.75, 3.2, 4);
        hullGeo.rotateX(Math.PI / 2);
        const hull = new THREE.Mesh(hullGeo, this.getMaterial());
        hull.position.set(0, 0, 0.3);
        this.registerComponent(hull, 'DELTA FUSELAGE', new THREE.Vector3(0, 0, 0));

        // 2. Swept Wings
        const wingGeo = new THREE.BoxGeometry(1.9, 0.05, 1.3);
        const wingL = new THREE.Mesh(wingGeo, this.getMaterial());
        wingL.position.set(1.25, 0, -0.4);
        wingL.rotation.y = -Math.PI / 12;
        this.registerComponent(wingL, 'SWEPT WING (L)', new THREE.Vector3(1.5, 0, -0.3));

        const wingR = new THREE.Mesh(wingGeo, this.getMaterial());
        wingR.position.set(-1.25, 0, -0.4);
        wingR.rotation.y = Math.PI / 12;
        this.registerComponent(wingR, 'SWEPT WING (R)', new THREE.Vector3(-1.5, 0, -0.3));

        // 3. Pressurized Cockpit Canopy
        const canopyGeo = new THREE.SphereGeometry(0.35, 16, 16);
        canopyGeo.scale(0.8, 0.7, 1.6);
        const canopy = new THREE.Mesh(canopyGeo, this.getMaterial());
        canopy.position.set(0, 0.32, 0.5);
        this.registerComponent(canopy, 'COCKPIT CANOPY', new THREE.Vector3(0, 0.9, 0.4));

        // 4. Twin Hyper-Drive Nacelles
        const nacelleGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.3, 16);
        nacelleGeo.rotateX(Math.PI / 2);
        const nacL = new THREE.Mesh(nacelleGeo, this.getMaterial());
        nacL.position.set(1.1, -0.1, -0.7);
        this.registerComponent(nacL, 'ION NACELLE (L)', new THREE.Vector3(1.1, -0.4, -0.9));

        const nacR = new THREE.Mesh(nacelleGeo, this.getMaterial());
        nacR.position.set(-1.1, -0.1, -0.7);
        this.registerComponent(nacR, 'ION NACELLE (R)', new THREE.Vector3(-1.1, -0.4, -0.9));

        // 5. Dorsal Stabilizer Fin
        const finGeo = new THREE.BoxGeometry(0.08, 0.85, 0.9);
        const fin = new THREE.Mesh(finGeo, this.getMaterial());
        fin.position.set(0, 0.58, -0.8);
        this.registerComponent(fin, 'DORSAL FIN', new THREE.Vector3(0, 1.1, -0.6));
    }

    buildWatchModel() {
        // 1. Titanium Unibody Casing
        const caseGeo = new THREE.CylinderGeometry(1.0, 1.0, 0.24, 24);
        const casing = new THREE.Mesh(caseGeo, this.getMaterial());
        casing.position.set(0, 0, 0);
        this.registerComponent(casing, 'TITANIUM CASE', new THREE.Vector3(0, 0, 0));

        // 2. Sapphire OLED Display
        const screenGeo = new THREE.CylinderGeometry(0.92, 0.92, 0.04, 24);
        const screen = new THREE.Mesh(screenGeo, this.getMaterial());
        screen.position.set(0, 0.14, 0);
        this.registerComponent(screen, 'SAPPHIRE DISPLAY', new THREE.Vector3(0, 0.8, 0));

        // 3. Tactile Crown Sensor
        const crownGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.22, 16);
        crownGeo.rotateZ(Math.PI / 2);
        const crown = new THREE.Mesh(crownGeo, this.getMaterial());
        crown.position.set(1.1, 0, 0);
        this.registerComponent(crown, 'CROWN SENSOR', new THREE.Vector3(0.8, 0, 0));

        // 4. Upper Strap
        const strapGeo = new THREE.BoxGeometry(0.75, 0.1, 1.4);
        const strapU = new THREE.Mesh(strapGeo, this.getMaterial());
        strapU.position.set(0, 0, 1.35);
        this.registerComponent(strapU, 'MAGNETIC STRAP (TOP)', new THREE.Vector3(0, 0, 1.1));

        // 5. Lower Strap
        const strapL = new THREE.Mesh(strapGeo, this.getMaterial());
        strapL.position.set(0, 0, -1.35);
        this.registerComponent(strapL, 'MAGNETIC STRAP (BTM)', new THREE.Vector3(0, 0, -1.1));

        // 6. Optical Bio-Sensor Array
        const sensorGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16);
        const sensor = new THREE.Mesh(sensorGeo, this.getMaterial());
        sensor.position.set(0, -0.14, 0);
        this.registerComponent(sensor, 'OPTICAL BIO-SENSOR', new THREE.Vector3(0, -0.7, 0));
    }

    buildHelmetModel() {
        // 1. Impact Composite Shell
        const shellGeo = new THREE.SphereGeometry(1.25, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.72);
        const shell = new THREE.Mesh(shellGeo, this.getMaterial());
        shell.position.set(0, 0.2, 0);
        this.registerComponent(shell, 'COMPOSITE SHELL', new THREE.Vector3(0, 0, 0));

        // 2. Panoramic Holographic Visor
        const visorGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.62, 20, 1, true, -Math.PI * 0.35, Math.PI * 0.7);
        const visor = new THREE.Mesh(visorGeo, this.getMaterial());
        visor.position.set(0, 0.15, 0.35);
        this.registerComponent(visor, 'HOLOGRAPHIC VISOR', new THREE.Vector3(0, 0.4, 1.1));

        // 3. Respiratory Filter
        const filterGeo = new THREE.BoxGeometry(0.65, 0.35, 0.52);
        const filter = new THREE.Mesh(filterGeo, this.getMaterial());
        filter.position.set(0, -0.52, 0.8);
        this.registerComponent(filter, 'RESPIRATORY FILTER', new THREE.Vector3(0, -0.6, 1.1));

        // 4. Acoustic Comms Pods
        const podGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16);
        podGeo.rotateZ(Math.PI / 2);
        const podL = new THREE.Mesh(podGeo, this.getMaterial());
        podL.position.set(1.25, 0.1, 0);
        this.registerComponent(podL, 'COMMS POD (L)', new THREE.Vector3(1.0, 0.1, 0));

        const podR = new THREE.Mesh(podGeo, this.getMaterial());
        podR.position.set(-1.25, 0.1, 0);
        this.registerComponent(podR, 'COMMS POD (R)', new THREE.Vector3(-1.0, 0.1, 0));

        // 5. Neck Collar
        const collarGeo = new THREE.TorusGeometry(0.85, 0.12, 16, 32);
        collarGeo.rotateX(Math.PI / 2);
        const collar = new THREE.Mesh(collarGeo, this.getMaterial());
        collar.position.set(0, -0.78, 0);
        this.registerComponent(collar, 'MAGNETIC COLLAR', new THREE.Vector3(0, -0.9, 0));
    }

    buildHeartModel() {
        // 1. Ventricular Core
        const coreGeo = new THREE.SphereGeometry(0.82, 20, 20);
        coreGeo.scale(1.1, 1.35, 0.95);
        const core = new THREE.Mesh(coreGeo, this.getMaterial());
        core.position.set(0, -0.15, 0);
        this.registerComponent(core, 'VENTRICULAR CORE', new THREE.Vector3(0, 0, 0));

        // 2. Aortic Arch Manifold
        const aortaGeo = new THREE.TorusGeometry(0.55, 0.14, 16, 32, Math.PI * 0.85);
        aortaGeo.rotateZ(Math.PI / 3);
        const aorta = new THREE.Mesh(aortaGeo, this.getMaterial());
        aorta.position.set(0.18, 0.72, 0);
        this.registerComponent(aorta, 'AORTIC ARCH', new THREE.Vector3(0.3, 0.9, 0));

        // 3. Vena Cava Conduit
        const venaGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.95, 16);
        const vena = new THREE.Mesh(venaGeo, this.getMaterial());
        vena.position.set(-0.45, 0.68, -0.1);
        this.registerComponent(vena, 'VENA CAVA CONDUIT', new THREE.Vector3(-0.6, 0.8, -0.2));

        // 4. Valve Rings
        const valveGeo = new THREE.TorusGeometry(0.32, 0.07, 16, 24);
        const valveL = new THREE.Mesh(valveGeo, this.getMaterial());
        valveL.position.set(0.28, 0.1, 0.45);
        this.registerComponent(valveL, 'ELECTRO-VALVE (L)', new THREE.Vector3(0.5, 0.2, 0.8));

        const valveR = new THREE.Mesh(valveGeo, this.getMaterial());
        valveR.position.set(-0.28, 0.1, 0.45);
        this.registerComponent(valveR, 'ELECTRO-VALVE (R)', new THREE.Vector3(-0.5, 0.2, 0.8));

        // 5. Auxiliary Power Module
        const pwrGeo = new THREE.BoxGeometry(0.42, 0.32, 0.32);
        const pwr = new THREE.Mesh(pwrGeo, this.getMaterial());
        pwr.position.set(0, -0.92, 0);
        this.registerComponent(pwr, 'POWER INTERFACE', new THREE.Vector3(0, -0.9, 0));
    }

    buildSatelliteModel() {
        // 1. Central Core Bus
        const busGeo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
        const bus = new THREE.Mesh(busGeo, this.getMaterial());
        bus.position.set(0, 0, 0);
        this.registerComponent(bus, 'SPACECRAFT BUS', new THREE.Vector3(0, 0, 0));

        // 2. Solar Arrays
        const panelGeo = new THREE.BoxGeometry(2.3, 0.04, 0.95);
        const panelL = new THREE.Mesh(panelGeo, this.getMaterial());
        panelL.position.set(2.1, 0, 0);
        this.registerComponent(panelL, 'SOLAR ARRAY (L)', new THREE.Vector3(1.8, 0, 0));

        const panelR = new THREE.Mesh(panelGeo, this.getMaterial());
        panelR.position.set(-2.1, 0, 0);
        this.registerComponent(panelR, 'SOLAR ARRAY (R)', new THREE.Vector3(-1.8, 0, 0));

        // 3. Parabolic Dish Antenna
        const dishGeo = new THREE.ConeGeometry(0.7, 0.35, 20, 1, true);
        dishGeo.rotateX(Math.PI);
        const dish = new THREE.Mesh(dishGeo, this.getMaterial());
        dish.position.set(0, 0.9, 0.4);
        this.registerComponent(dish, 'PARABOLIC DISH', new THREE.Vector3(0, 1.1, 0.6));

        // 4. Magnetometer Mast
        const mastGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.2, 12);
        const mast = new THREE.Mesh(mastGeo, this.getMaterial());
        mast.position.set(0, -1.35, 0);
        this.registerComponent(mast, 'SENSOR MAST', new THREE.Vector3(0, -1.2, 0));

        // 5. Reaction Thrusters
        const rcsGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
        const rcs = new THREE.Mesh(rcsGeo, this.getMaterial());
        rcs.position.set(0, 0, -0.75);
        this.registerComponent(rcs, 'RCS MODULE', new THREE.Vector3(0, 0, -0.9));
    }

    buildLaptopModel() {
        // 1. Base Keyboard Deck
        const baseGeo = new THREE.BoxGeometry(2.2, 0.08, 1.5);
        const base = new THREE.Mesh(baseGeo, this.getMaterial());
        base.position.set(0, -0.3, 0.3);
        this.registerComponent(base, 'KEYBOARD DECK', new THREE.Vector3(0, -0.5, 0.3));

        // 2. OLED Display Lid
        const lidGeo = new THREE.BoxGeometry(2.2, 1.4, 0.06);
        const lid = new THREE.Mesh(lidGeo, this.getMaterial());
        lid.position.set(0, 0.48, -0.42);
        lid.rotation.x = -Math.PI / 9;
        this.registerComponent(lid, 'OLED DISPLAY LID', new THREE.Vector3(0, 0.8, -0.7));

        // 3. Precision Friction Hinge
        const hingeGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.1, 16);
        hingeGeo.rotateZ(Math.PI / 2);
        const hinge = new THREE.Mesh(hingeGeo, this.getMaterial());
        hinge.position.set(0, -0.22, -0.42);
        this.registerComponent(hinge, 'FRICTION HINGE', new THREE.Vector3(0, 0.1, -0.4));

        // 4. Precision Glass Trackpad
        const padGeo = new THREE.BoxGeometry(0.75, 0.02, 0.5);
        const pad = new THREE.Mesh(padGeo, this.getMaterial());
        pad.position.set(0, -0.24, 0.72);
        this.registerComponent(pad, 'GLASS TRACKPAD', new THREE.Vector3(0, 0.4, 0.7));

        // 5. Vapor Cooling Exhausts
        const ventGeo = new THREE.BoxGeometry(1.8, 0.08, 0.18);
        const vent = new THREE.Mesh(ventGeo, this.getMaterial());
        vent.position.set(0, -0.3, -0.5);
        this.registerComponent(vent, 'VAPOR EXHAUST', new THREE.Vector3(0, -0.4, -0.9));
    }

    buildDynamicAIModel(objectData = {}) {
        const comps = (objectData && objectData.components) || [
            'PRIMARY NUCLEUS',
            'HARMONIC RING',
            'UPPER PYLON ARRAY',
            'LATERAL SENSOR (L)',
            'LATERAL SENSOR (R)',
            'FLUX BASE'
        ];

        // 1. Central Core
        const coreGeo = new THREE.IcosahedronGeometry(0.85, 2);
        const core = new THREE.Mesh(coreGeo, this.getMaterial());
        core.position.set(0, 0, 0);
        this.registerComponent(core, comps[0] || 'CENTRAL CORE', new THREE.Vector3(0, 0, 0));

        // 2. Equatorial Harmonic Ring
        const ringGeo = new THREE.TorusGeometry(1.4, 0.12, 16, 40);
        ringGeo.rotateX(Math.PI / 3);
        const ring = new THREE.Mesh(ringGeo, this.getMaterial());
        this.registerComponent(ring, comps[1] || 'HARMONIC RING', new THREE.Vector3(0, 0.7, 0.7));

        // 3. Upper Pylon Array
        const topGeo = new THREE.ConeGeometry(0.48, 1.2, 6);
        const top = new THREE.Mesh(topGeo, this.getMaterial());
        top.position.set(0, 0.95, 0);
        this.registerComponent(top, comps[2] || 'UPPER EMITTER', new THREE.Vector3(0, 1.2, 0));

        // 4. Lateral Pods
        const podGeo = new THREE.CylinderGeometry(0.22, 0.22, 1.1, 16);
        const podL = new THREE.Mesh(podGeo, this.getMaterial());
        podL.position.set(1.15, 0, 0);
        this.registerComponent(podL, comps[3] || 'LATERAL SENSOR (L)', new THREE.Vector3(1.3, 0, 0));

        const podR = new THREE.Mesh(podGeo, this.getMaterial());
        podR.position.set(-1.15, 0, 0);
        this.registerComponent(podR, comps[4] || 'LATERAL SENSOR (R)', new THREE.Vector3(-1.3, 0, 0));

        // 5. Lower Base / Foundation
        const btmGeo = new THREE.CylinderGeometry(0.85, 0.55, 0.35, 8);
        const btm = new THREE.Mesh(btmGeo, this.getMaterial());
        btm.position.set(0, -0.9, 0);
        this.registerComponent(btm, comps[5] || 'FLUX BASE', new THREE.Vector3(0, -1.1, 0));
    }

    buildGenericModel() {
        this.buildDynamicAIModel({});
    }

    // =========================================================================
    // 11 Visual Rendering Modes (Hologram Lab)
    // =========================================================================

    getMaterial(mode = this.currentMode) {
        switch (mode) {
            case 'wireframe':
                return new THREE.MeshBasicMaterial({
                    color: 0x00f5ff,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.88
                });

            case 'xray':
                return new THREE.MeshStandardMaterial({
                    color: 0x00ff88,
                    roughness: 0.1,
                    metalness: 0.9,
                    transparent: true,
                    opacity: 0.35,
                    wireframe: false,
                    emissive: 0x003311
                });

            case 'blueprint':
                return new THREE.MeshBasicMaterial({
                    color: 0x0055ff,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.95
                });

            case 'thermal':
                return new THREE.MeshStandardMaterial({
                    color: 0xff3300,
                    emissive: 0xffaa00,
                    roughness: 0.3,
                    metalness: 0.4,
                    transparent: true,
                    opacity: 0.85
                });

            case 'night_vision':
                return new THREE.MeshBasicMaterial({
                    color: 0x00ff44,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.9
                });

            case 'glass':
                return new THREE.MeshPhysicalMaterial({
                    color: 0xffffff,
                    transmission: 0.9,
                    opacity: 1.0,
                    transparent: true,
                    roughness: 0.1,
                    ior: 1.5,
                    thickness: 0.8
                });

            case 'chrome':
                return new THREE.MeshStandardMaterial({
                    color: 0xcccccc,
                    metalness: 0.98,
                    roughness: 0.05,
                    emissive: 0x112233
                });

            case 'neon':
                return new THREE.MeshStandardMaterial({
                    color: 0xff0077,
                    emissive: 0x00f5ff,
                    emissiveIntensity: 0.6,
                    roughness: 0.2,
                    metalness: 0.8
                });

            case 'skeleton':
                return new THREE.MeshBasicMaterial({
                    color: 0xffffff,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.6
                });

            case 'particle':
                // Particle mode is handled by converting meshes to point cloud
                return new THREE.MeshBasicMaterial({
                    color: 0x00f5ff,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.4
                });

            default: // 'hologram'
                return new THREE.MeshStandardMaterial({
                    color: 0x00f5ff,
                    emissive: 0x003355,
                    emissiveIntensity: 0.7,
                    roughness: 0.25,
                    metalness: 0.85,
                    transparent: true,
                    opacity: 0.78,
                    wireframe: false
                });
        }
    }

    applyVisualMode(modeName) {
        this.currentMode = modeName;
        const newMat = this.getMaterial(modeName);

        this.modelComponents.forEach(comp => {
            comp.mesh.material = newMat;
        });

        // Update active pill in UI
        document.querySelectorAll('.lab-mode-pill').forEach(pill => {
            if (pill.getAttribute('data-mode') === modeName) {
                pill.classList.add('active');
            } else {
                pill.classList.remove('active');
            }
        });
    }

    // =========================================================================
    // Exploded View System with Floating HUD Labels
    // =========================================================================

    toggleExplode() {
        this.isExploded = !this.isExploded;
        this.targetExplosionProgress = this.isExploded ? 1.0 : 0.0;

        const btn = document.getElementById('holo-explode-btn');
        if (btn) {
            btn.innerHTML = this.isExploded
                ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg><span>Assemble</span>`
                : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg><span>Explode</span>`;
        }

        if (this.isExploded) {
            this.createLabels();
        } else {
            this.clearLabels();
        }
    }

    createLabels() {
        this.clearLabels();
        if (!this.labelsOverlay) return;

        this.modelComponents.forEach((comp, idx) => {
            const tag = document.createElement('div');
            tag.className = 'component-hud-tag';
            tag.innerHTML = `<span class="tag-dot"></span><span class="tag-text">${comp.name}</span>`;
            this.labelsOverlay.appendChild(tag);
            comp.labelEl = tag;
        });
    }

    clearLabels() {
        if (this.labelsOverlay) {
            this.labelsOverlay.innerHTML = '';
        }
        this.modelComponents.forEach(c => c.labelEl = null);
    }

    updateLabelsPosition() {
        if (!this.isExploded || !this.labelsOverlay || !this.camera) return;

        const width = this.container.clientWidth;
        const height = this.container.clientHeight;

        this.modelComponents.forEach(comp => {
            if (!comp.labelEl) return;

            // Get world position of component
            const worldPos = new THREE.Vector3();
            comp.mesh.getWorldPosition(worldPos);

            // Project to screen coordinate
            worldPos.project(this.camera);

            // Check if behind camera
            if (worldPos.z > 1) {
                comp.labelEl.style.display = 'none';
                return;
            }

            const x = (worldPos.x * 0.5 + 0.5) * width;
            const y = (-(worldPos.y * 0.5) + 0.5) * height;

            comp.labelEl.style.display = 'flex';
            comp.labelEl.style.left = `${x}px`;
            comp.labelEl.style.top = `${y}px`;
        });
    }

    // =========================================================================
    // Smart Camera Views
    // =========================================================================

    setCameraView(viewName) {
        this.isAutoRotating = false;
        switch (viewName) {
            case 'front':
                this.targetRotation = { x: 0, y: 0 };
                break;
            case 'back':
                this.targetRotation = { x: 0, y: Math.PI };
                break;
            case 'left':
                this.targetRotation = { x: 0, y: Math.PI / 2 };
                break;
            case 'right':
                this.targetRotation = { x: 0, y: -Math.PI / 2 };
                break;
            case 'top':
                this.targetRotation = { x: Math.PI / 2 - 0.05, y: 0 };
                break;
            case 'bottom':
                this.targetRotation = { x: -Math.PI / 2 + 0.05, y: 0 };
                break;
            case 'three_quarter':
            default:
                this.targetRotation = { x: 0.35, y: 0.7 };
                break;
        }
    }

    toggleAutoRotate() {
        this.isAutoRotating = !this.isAutoRotating;
        const btn = document.getElementById('holo-orbit-btn');
        if (btn) btn.classList.toggle('active', this.isAutoRotating);
    }

    resetCamera() {
        this.targetRotation = { x: 0.25, y: 0.65 };
        this.currentRotation = { x: 0.25, y: 0.65 };
        this.targetZoom = 4.8;
        this.isAutoRotating = true;
    }

    // =========================================================================
    // Animation Loop
    // =========================================================================

    animate() {
        this.animationId = requestAnimationFrame(() => this.animate());

        const delta = this.clock.getDelta();
        const elapsed = this.clock.getElapsedTime();

        // 1. Smooth interpolation of rotation & zoom
        if (this.isAutoRotating && !this.isDragging) {
            this.targetRotation.y += delta * 0.45;
        }

        this.currentRotation.x += (this.targetRotation.x - this.currentRotation.x) * 0.1;
        this.currentRotation.y += (this.targetRotation.y - this.currentRotation.y) * 0.1;
        this.zoomDistance += (this.targetZoom - this.zoomDistance) * 0.1;

        if (this.camera) {
            this.camera.position.z = this.zoomDistance;
        }

        if (this.currentModelGroup) {
            this.currentModelGroup.rotation.x = this.currentRotation.x;
            this.currentModelGroup.rotation.y = this.currentRotation.y;
        }

        // 2. Smooth Explosion Progress Interpolation
        this.explosionProgress += (this.targetExplosionProgress - this.explosionProgress) * 0.08;

        this.modelComponents.forEach(comp => {
            comp.mesh.position.lerpVectors(comp.basePos, comp.explodePos, this.explosionProgress);
        });

        // 3. Animated Hologram Laser Scan Ring
        if (this.scanPlane) {
            this.scanY += delta * 1.8 * this.scanDirection;
            if (this.scanY > 1.8) {
                this.scanY = 1.8;
                this.scanDirection = -1;
            } else if (this.scanY < -1.2) {
                this.scanY = -1.2;
                this.scanDirection = 1;
            }
            this.scanPlane.position.y = this.scanY;
        }

        // 4. Ground Sweeper Beam
        if (this.radarSweep) {
            this.radarSweep.rotation.z = elapsed * 0.8;
        }

        // 5. Particles Drift
        if (this.particles) {
            this.particles.rotation.y = elapsed * 0.05;
        }

        // 6. Update Screen Coordinate Labels for Exploded Parts
        if (this.isExploded) {
            this.updateLabelsPosition();
        }

        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }

    onResize() {
        if (!this.container || !this.renderer || !this.camera) return;
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }
}

// Global instance
window.hologramEngine = new HologramEngine();
