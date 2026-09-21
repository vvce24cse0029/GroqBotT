/**
 * KORTEX.AI - 3D Virtual Pop-up Chatbot Entity
 * Powered by Three.js
 */

let scene, camera, renderer;
let coreSphere, wireframeMesh, particleSystem, ring1, ring2;
let botState = 'idle'; // 'idle', 'listening', 'thinking', 'speaking'
let animationFrameId;
let containerElement = null;

// Interaction tracking
let isDragging = false;
let previousMousePosition = { x: 0, y: 0 };
let targetRotation = { x: 0, y: 0 };
let currentRotation = { x: 0, y: 0 };

function initThreeBot(containerId) {
    containerElement = document.getElementById(containerId);
    if (!containerElement) return;

    // Clean up previous canvas if any
    while (containerElement.firstChild) {
        if (containerElement.firstChild.tagName === 'CANVAS') {
            containerElement.removeChild(containerElement.firstChild);
        } else {
            break;
        }
    }

    const width = containerElement.clientWidth || 600;
    const height = containerElement.clientHeight || 400;

    // 1. Scene
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x06070a, 0.05);

    // 2. Camera
    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.z = 5.2;

    // 3. Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    containerElement.appendChild(renderer.domElement);

    // 4. Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const pointLight1 = new THREE.PointLight(0x00f5ff, 3, 20);
    pointLight1.position.set(4, 4, 4);
    scene.add(pointLight1);

    const pointLight2 = new THREE.PointLight(0x8a2be2, 3, 20);
    pointLight2.position.set(-4, -4, 2);
    scene.add(pointLight2);

    // 5. Inner Core Sphere (Glowing Energy Nucleus)
    const coreGeo = new THREE.SphereGeometry(1.0, 32, 32);
    const coreMat = new THREE.MeshStandardMaterial({
        color: 0x00f5ff,
        emissive: 0x005577,
        roughness: 0.2,
        metalness: 0.8,
        wireframe: false
    });
    coreSphere = new THREE.Mesh(coreGeo, coreMat);
    scene.add(coreSphere);

    // 6. Holographic Outer Wireframe (Geodesic Matrix)
    const wireGeo = new THREE.IcosahedronGeometry(1.4, 2);
    const wireMat = new THREE.MeshBasicMaterial({
        color: 0x7928ca,
        wireframe: true,
        transparent: true,
        opacity: 0.45
    });
    wireframeMesh = new THREE.Mesh(wireGeo, wireMat);
    scene.add(wireframeMesh);

    // 7. Particle Halo Ring (Star Field Galaxy)
    const particleCount = 450;
    const particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
        const radius = 1.6 + Math.random() * 1.2;
        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.5) * Math.PI;

        positions[i * 3] = radius * Math.cos(theta) * Math.cos(phi);
        positions[i * 3 + 1] = radius * Math.sin(phi);
        positions[i * 3 + 2] = radius * Math.sin(theta) * Math.cos(phi);

        // Gradient colors (cyan to violet)
        colors[i * 3] = Math.random() > 0.5 ? 0.0 : 0.6; // R
        colors[i * 3 + 1] = Math.random() > 0.5 ? 0.96 : 0.16; // G
        colors[i * 3 + 2] = 1.0; // B
    }

    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particleMat = new THREE.PointsMaterial({
        size: 0.04,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending
    });

    particleSystem = new THREE.Points(particleGeo, particleMat);
    scene.add(particleSystem);

    // 8. Orbital Rings
    const ringGeo1 = new THREE.TorusGeometry(1.9, 0.015, 16, 100);
    const ringMat1 = new THREE.MeshBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.4 });
    ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI / 3;
    scene.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(2.1, 0.015, 16, 100);
    const ringMat2 = new THREE.MeshBasicMaterial({ color: 0x8a2be2, transparent: true, opacity: 0.35 });
    ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.y = Math.PI / 4;
    scene.add(ring2);

    // Mouse Controls Setup
    setupInteractionListeners();

    // Start Animation Loop
    animate();
}

function setupInteractionListeners() {
    if (!containerElement) return;

    containerElement.addEventListener('mousedown', (e) => {
        isDragging = true;
        previousMousePosition = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const deltaX = e.clientX - previousMousePosition.x;
        const deltaY = e.clientY - previousMousePosition.y;

        targetRotation.y += deltaX * 0.008;
        targetRotation.x += deltaY * 0.008;

        previousMousePosition = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('mouseup', () => {
        isDragging = false;
    });

    // Touch support for mobile
    containerElement.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) {
            isDragging = true;
            previousMousePosition = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
    });

    window.addEventListener('touchmove', (e) => {
        if (!isDragging || e.touches.length !== 1) return;
        const deltaX = e.touches[0].clientX - previousMousePosition.x;
        const deltaY = e.touches[0].clientY - previousMousePosition.y;

        targetRotation.y += deltaX * 0.01;
        targetRotation.x += deltaY * 0.01;

        previousMousePosition = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    });

    window.addEventListener('touchend', () => {
        isDragging = false;
    });

    // Scroll to zoom
    containerElement.addEventListener('wheel', (e) => {
        e.preventDefault();
        camera.position.z = Math.max(3.0, Math.min(8.0, camera.position.z + e.deltaY * 0.003));
    });
}

function setBotState(newState) {
    botState = newState;
    const stateTag = document.getElementById('bot-3d-state-tag');
    const syncVal = document.getElementById('hud-sync-val');
    const auraVal = document.getElementById('hud-aura-val');
    const caption = document.getElementById('bot-caption-text');

    if (stateTag) stateTag.textContent = `STATUS: ${newState.toUpperCase()}`;

    switch (newState) {
        case 'listening':
            if (wireframeMesh) wireframeMesh.material.color.setHex(0xff0055);
            if (coreSphere) coreSphere.material.emissive.setHex(0x550022);
            if (syncVal) syncVal.textContent = 'LISTENING';
            if (auraVal) auraVal.textContent = 'MIC VORTEX';
            if (caption) caption.textContent = '"I am processing your voice input in real time..."';
            break;

        case 'thinking':
            if (wireframeMesh) wireframeMesh.material.color.setHex(0x00ff88);
            if (coreSphere) coreSphere.material.emissive.setHex(0x004422);
            if (syncVal) syncVal.textContent = 'REASONING';
            if (auraVal) auraVal.textContent = 'HYPER-SOLVER';
            if (caption) caption.textContent = '"Computing the most feasible solution for you..."';
            break;

        case 'speaking':
            if (wireframeMesh) wireframeMesh.material.color.setHex(0x00f5ff);
            if (coreSphere) coreSphere.material.emissive.setHex(0x005577);
            if (syncVal) syncVal.textContent = 'VOCALIZING';
            if (auraVal) auraVal.textContent = 'AUDIO SYNTH';
            if (caption) caption.textContent = '"Speaking response with neural voice pacing..."';
            break;

        default: // 'idle'
            if (wireframeMesh) wireframeMesh.material.color.setHex(0x7928ca);
            if (coreSphere) coreSphere.material.emissive.setHex(0x002244);
            if (syncVal) syncVal.textContent = 'ACTIVE';
            if (auraVal) auraVal.textContent = 'ONLINE';
            if (caption) caption.textContent = '"I am KORTEX. Ready for commands, voice, code, or images."';
            break;
    }
}

function resetBotCamera() {
    if (camera) {
        camera.position.set(0, 0, 5.2);
    }
    targetRotation = { x: 0, y: 0 };
    currentRotation = { x: 0, y: 0 };
}

function resizeThreeBot() {
    if (!containerElement || !renderer || !camera) return;
    const width = containerElement.clientWidth;
    const height = containerElement.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
}

let clock = new THREE.Clock();

function animate() {
    animationFrameId = requestAnimationFrame(animate);

    const elapsedTime = clock.getElapsedTime();

    // Smooth rotation interpolation
    currentRotation.x += (targetRotation.x - currentRotation.x) * 0.1;
    currentRotation.y += (targetRotation.y - currentRotation.y) * 0.1;

    let speedMultiplier = 1.0;
    let pulseScale = 1.0;

    if (botState === 'thinking') {
        speedMultiplier = 3.5;
        pulseScale = 1.0 + Math.sin(elapsedTime * 12) * 0.08;
    } else if (botState === 'speaking') {
        speedMultiplier = 1.8;
        pulseScale = 1.0 + Math.sin(elapsedTime * 8) * 0.12;
    } else if (botState === 'listening') {
        speedMultiplier = 2.0;
        pulseScale = 1.0 + Math.sin(elapsedTime * 6) * 0.06;
    } else {
        // Idle breathing
        pulseScale = 1.0 + Math.sin(elapsedTime * 2) * 0.04;
    }

    // Core sphere pulse
    if (coreSphere) {
        coreSphere.scale.set(pulseScale, pulseScale, pulseScale);
        coreSphere.rotation.y = currentRotation.y + elapsedTime * 0.3 * speedMultiplier;
        coreSphere.rotation.x = currentRotation.x;
    }

    // Wireframe mesh counter rotation
    if (wireframeMesh) {
        wireframeMesh.rotation.y = currentRotation.y - elapsedTime * 0.25 * speedMultiplier;
        wireframeMesh.rotation.x = currentRotation.x + elapsedTime * 0.15;
    }

    // Orbiting particle system
    if (particleSystem) {
        particleSystem.rotation.y = currentRotation.y + elapsedTime * 0.12 * speedMultiplier;
        particleSystem.rotation.z = elapsedTime * 0.08;
    }

    // Rings rotation
    if (ring1) {
        ring1.rotation.z = elapsedTime * 0.4 * speedMultiplier;
    }
    if (ring2) {
        ring2.rotation.z = -elapsedTime * 0.3 * speedMultiplier;
    }

    renderer.render(scene, camera);
}

window.addEventListener('resize', resizeThreeBot);
