/**
 * KORTEX.AI - Frontend Controller & Hologram Integration
 * Unified system: Groq SSE Streaming, In-App Image Studio with Lightbox/Variations,
 * 3D Hologram Projection Engine, Hologram Vault, AI Object Inspector,
 * Audio Assistant, and Natural Voice/Text Commands.
 */

// Global State
let currentSessionId = null;
let chatSessions = [];
let currentAttachedImage = null; // { base64, filename }
let isAudioAssistantActive = false;
let speechSynth = window.speechSynthesis;
let currentSpeechUtterance = null;
let speechVoices = [];
let selectedVoice = null;
let speechRecognizer = null;
let isRecording = false;
let mediaRecorder = null;
let recordedAudioChunks = [];
let isGeneratingStream = false;

// Lightbox state
let lightboxZoom = 1.0;
let lightboxPan = { x: 0, y: 0 };
let isPanning = false;
let panStart = { x: 0, y: 0 };
let currentActiveObjectData = null;

// Initialize on DOM Loaded
document.addEventListener('DOMContentLoaded', () => {
    initNeuralCanvas();
    initSessionStorage();
    initSpeechSynthesis();
    initSpeechRecognition();
    initEventListeners();
    initHologramWorkspace();
    initHologramVault();
    initImageLightbox();
    checkApiStatus();
});

/* ==========================================================================
   1. Interactive Neural Network Background Canvas
   ========================================================================== */
function initNeuralCanvas() {
    const canvas = document.getElementById('neural-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;

    window.addEventListener('resize', () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    });

    const nodeCount = Math.floor((width * height) / 18000);
    const nodes = [];

    for (let i = 0; i < nodeCount; i++) {
        nodes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.4,
            vy: (Math.random() - 0.5) * 0.4,
            radius: Math.random() * 2 + 1,
            alpha: Math.random() * 0.5 + 0.2
        });
    }

    function renderNeuralGrid() {
        ctx.clearRect(0, 0, width, height);

        // Draw connections
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const dx = nodes[i].x - nodes[j].x;
                const dy = nodes[i].y - nodes[j].y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < 130) {
                    const lineAlpha = (1 - dist / 130) * 0.15;
                    ctx.beginPath();
                    ctx.moveTo(nodes[i].x, nodes[i].y);
                    ctx.lineTo(nodes[j].x, nodes[j].y);
                    ctx.strokeStyle = `rgba(0, 245, 255, ${lineAlpha})`;
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                }
            }
        }

        // Draw nodes
        for (let i = 0; i < nodes.length; i++) {
            const node = nodes[i];
            node.x += node.vx;
            node.y += node.vy;

            if (node.x < 0 || node.x > width) node.vx *= -1;
            if (node.y < 0 || node.y > height) node.vy *= -1;

            ctx.beginPath();
            ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(0, 245, 255, ${node.alpha})`;
            ctx.shadowBlur = 8;
            ctx.shadowColor = '#00f5ff';
            ctx.fill();
            ctx.shadowBlur = 0;
        }

        requestAnimationFrame(renderNeuralGrid);
    }

    renderNeuralGrid();
}

/* ==========================================================================
   2. Session & Local Storage Management
   ========================================================================== */
function initSessionStorage() {
    try {
        const stored = localStorage.getItem('kortex_chat_sessions');
        if (stored) {
            chatSessions = JSON.parse(stored);
        }
    } catch (e) {
        console.error('Failed to parse sessions from localStorage:', e);
        chatSessions = [];
    }

    if (chatSessions.length === 0) {
        createNewSession();
    } else {
        loadSession(chatSessions[0].id);
    }
    renderHistoryList();
}

function saveSessionsToStorage() {
    localStorage.setItem('kortex_chat_sessions', JSON.stringify(chatSessions));
    renderHistoryList();
}

function createNewSession() {
    const newSession = {
        id: 'session_' + Date.now(),
        title: 'New Session',
        createdAt: new Date().toISOString(),
        messages: []
    };
    chatSessions.unshift(newSession);
    currentSessionId = newSession.id;
    saveSessionsToStorage();
    renderCurrentMessages();

    clearAttachment();
    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
        chatInput.value = '';
        chatInput.focus();
    }
}

function loadSession(sessionId) {
    currentSessionId = sessionId;
    saveSessionsToStorage();
    renderCurrentMessages();
}

function deleteSession(sessionId, event) {
    if (event) event.stopPropagation();
    chatSessions = chatSessions.filter(s => s.id !== sessionId);
    if (chatSessions.length === 0) {
        createNewSession();
    } else {
        if (currentSessionId === sessionId) {
            currentSessionId = chatSessions[0].id;
        }
        saveSessionsToStorage();
        renderCurrentMessages();
    }
}

function getCurrentSession() {
    return chatSessions.find(s => s.id === currentSessionId) || chatSessions[0];
}

function renderHistoryList() {
    const list = document.getElementById('history-list');
    if (!list) return;
    list.innerHTML = '';

    chatSessions.forEach(session => {
        const item = document.createElement('div');
        item.className = `history-item ${session.id === currentSessionId ? 'active' : ''}`;
        item.onclick = () => loadSession(session.id);

        item.innerHTML = `
            <span class="history-title" title="${escapeHtml(session.title)}">${escapeHtml(session.title)}</span>
            <button class="history-delete-btn" title="Delete session">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        `;

        item.querySelector('.history-delete-btn').onclick = (e) => deleteSession(session.id, e);
        list.appendChild(item);
    });
}

/* ==========================================================================
   3. Message Feed Rendering & Interactive Image Cards
   ========================================================================== */
function renderCurrentMessages() {
    const session = getCurrentSession();
    const container = document.getElementById('messages-container');
    const hero = document.getElementById('hero-welcome');

    if (!container || !hero) return;

    container.innerHTML = '';

    if (!session || session.messages.length === 0) {
        hero.style.display = 'flex';
        container.style.display = 'none';
        return;
    }

    hero.style.display = 'none';
    container.style.display = 'flex';

    session.messages.forEach(msg => {
        appendMessageToDOM(msg.role, msg.content, msg.image, false);
    });

    scrollChatToBottom();
}

function appendMessageToDOM(role, content, image = null, isStreaming = false) {
    const container = document.getElementById('messages-container');
    const hero = document.getElementById('hero-welcome');
    if (hero) hero.style.display = 'none';
    if (container) container.style.display = 'flex';

    const row = document.createElement('div');
    row.className = `message-row ${role}`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.innerHTML = role === 'user' ? 'U' : 'KX';

    const body = document.createElement('div');
    body.className = 'message-body';

    // User attached image
    if (image) {
        const imgEl = document.createElement('img');
        imgEl.className = 'user-img-attachment';
        imgEl.src = image;
        imgEl.alt = 'Attached Image';
        body.appendChild(imgEl);
    }

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    if (role === 'assistant') {
        if (content.toLowerCase().includes('feasible') || content.toLowerCase().includes('optimal solution') || content.toLowerCase().includes('root cause')) {
            const ribbon = document.createElement('div');
            ribbon.className = 'solution-ribbon';
            ribbon.innerHTML = '⚡ Optimal Feasible Recommendation';
            bubble.appendChild(ribbon);
        }

        const contentDiv = document.createElement('div');
        contentDiv.className = 'formatted-markdown';
        contentDiv.innerHTML = formatMarkdown(content);
        bubble.appendChild(contentDiv);

        if (isStreaming) {
            const cursor = document.createElement('span');
            cursor.className = 'cursor-blink';
            bubble.appendChild(cursor);
        }

        body.appendChild(bubble);

        // Assistant action toolbar
        const actions = document.createElement('div');
        actions.className = 'msg-actions';
        actions.innerHTML = `
            <button class="msg-action-btn copy-msg-btn" title="Copy response">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                <span>Copy</span>
            </button>
            <button class="msg-action-btn speak-msg-btn" title="Speak with Audio Assistant">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
                <span>Speak</span>
            </button>
        `;

        actions.querySelector('.copy-msg-btn').onclick = () => {
            navigator.clipboard.writeText(content);
            const btn = actions.querySelector('.copy-msg-btn span');
            btn.textContent = 'Copied!';
            setTimeout(() => btn.textContent = 'Copy', 1500);
        };

        actions.querySelector('.speak-msg-btn').onclick = () => {
            speakAssistantText(content);
        };

        body.appendChild(actions);
    } else {
        bubble.textContent = content;
        body.appendChild(bubble);
    }

    row.appendChild(avatar);
    row.appendChild(body);
    container.appendChild(row);

    // Enhance code blocks and AI image cards
    enhanceRenderedElements(row, content);
    scrollChatToBottom();

    return row;
}

function formatMarkdown(text) {
    if (!text) return '';
    try {
        marked.setOptions({ breaks: true, gfm: true });
        return marked.parse(text);
    } catch (e) {
        return escapeHtml(text);
    }
}

/**
 * Transforms standard markdown elements into rich interactive cards:
 * 1. Syntax-highlighted code blocks with copy buttons.
 * 2. Interactive AI Image Cards with "PROJECT IN 3D", Regenerate, Edit, Variations, Download, Lightbox.
 */
function enhanceRenderedElements(scope = document, rawContent = '') {
    // 1. Code blocks
    scope.querySelectorAll('pre code').forEach((block) => {
        hljs.highlightElement(block);

        const pre = block.parentElement;
        if (pre && !pre.parentElement.classList.contains('code-container')) {
            const container = document.createElement('div');
            container.className = 'code-container';

            const header = document.createElement('div');
            header.className = 'code-header';

            let lang = 'CODE';
            block.classList.forEach(cls => {
                if (cls.startsWith('language-')) {
                    lang = cls.replace('language-', '').toUpperCase();
                }
            });

            header.innerHTML = `
                <span>${lang}</span>
                <button class="copy-code-btn">Copy code</button>
            `;

            header.querySelector('.copy-code-btn').onclick = () => {
                navigator.clipboard.writeText(block.innerText);
                const btn = header.querySelector('.copy-code-btn');
                btn.textContent = 'Copied!';
                setTimeout(() => btn.textContent = 'Copy code', 1500);
            };

            pre.parentNode.insertBefore(container, pre);
            container.appendChild(header);
            container.appendChild(pre);
        }
    });

    // Extract metadata JSON comment if present
    let metaObj = null;
    const metaMatch = rawContent.match(/<!--\s*KORTEX_IMAGE_META:\s*({.*?})\s*-->/s);
    if (metaMatch) {
        try {
            metaObj = JSON.parse(metaMatch[1]);
        } catch (err) {}
    }

    // 2. Wrap AI-generated images in interactive card (Requirement 1 & 2)
    scope.querySelectorAll('.formatted-markdown img').forEach((img) => {
        if (!img.parentElement.classList.contains('ai-image-wrapper') && !img.classList.contains('user-img-attachment')) {
            const prompt = img.getAttribute('alt') || 'AI Artwork';
            const imgUrl = img.src;

            // Auto-detect 3D suitability from prompt if not in metadata
            let is3DSuitable = metaObj ? metaObj.is_3d_suitable : isPromptSuitableFor3D(prompt);
            let objectCategory = metaObj ? metaObj.category : getCategoryFromPrompt(prompt);
            let objectName = metaObj ? metaObj.object_name : prompt.capitalize();

            const wrapper = document.createElement('div');
            wrapper.className = 'ai-image-wrapper';

            // Click image to open Fullscreen Lightbox (Requirement 1)
            img.style.cursor = 'zoom-in';
            img.onclick = () => openImageLightbox(imgUrl, prompt, {
                is_3d_suitable: is3DSuitable,
                category: objectCategory,
                object_name: objectName,
                components: metaObj ? metaObj.components : null,
                materials: metaObj ? metaObj.materials : null,
                dimensions: metaObj ? metaObj.dimensions : null,
                functions: metaObj ? metaObj.functions : null
            });

            // Action Toolbar
            const toolbar = document.createElement('div');
            toolbar.className = 'ai-image-toolbar';

            let project3DBtnHTML = '';
            if (is3DSuitable) {
                project3DBtnHTML = `
                    <button class="ai-image-download-btn project-3d-btn glow-action-btn" style="padding: 5px 14px;">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
                        <span>PROJECT IN 3D</span>
                    </button>
                `;
            }

            toolbar.innerHTML = `
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    ${project3DBtnHTML}
                    <button class="action-pill-btn act-regen-btn" title="Regenerate with new seed">Regenerate</button>
                    <button class="action-pill-btn act-var-btn" title="Create Variations">Variations</button>
                    <button class="action-pill-btn act-edit-btn" title="Edit Prompt">Edit</button>
                    <a href="${imgUrl}" download="kortex_art_${Date.now()}.jpg" target="_blank" class="action-pill-btn" title="Download High-Res">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                        <span>Download</span>
                    </a>
                    <button class="action-pill-btn act-vault-btn" title="Save to Hologram Vault">Save to Vault</button>
                </div>
            `;

            // Wire Project 3D button
            const projectBtn = toolbar.querySelector('.project-3d-btn');
            if (projectBtn) {
                projectBtn.onclick = () => {
                    openHologramWorkspaceWithObject({
                        is_3d_suitable: true,
                        category: objectCategory,
                        object_name: objectName,
                        components: metaObj ? metaObj.components : null,
                        materials: metaObj ? metaObj.materials : null,
                        dimensions: metaObj ? metaObj.dimensions : null,
                        functions: metaObj ? metaObj.functions : null,
                        imageUrl: imgUrl
                    });
                };
            }

            // Wire Regenerate button
            const regenBtn = toolbar.querySelector('.act-regen-btn');
            if (regenBtn) {
                regenBtn.onclick = () => handleRegenerateImage(prompt);
            }

            // Wire Variations button
            const varBtn = toolbar.querySelector('.act-var-btn');
            if (varBtn) {
                varBtn.onclick = () => handleImageVariations(prompt);
            }

            // Wire Edit button
            const editBtn = toolbar.querySelector('.act-edit-btn');
            if (editBtn) {
                editBtn.onclick = () => handleEditImagePrompt(prompt);
            }

            // Wire Save to Vault button
            const vaultBtn = toolbar.querySelector('.act-vault-btn');
            if (vaultBtn) {
                vaultBtn.onclick = () => {
                    saveObjectToVault({
                        name: objectName,
                        category: objectCategory,
                        imageUrl: imgUrl,
                        date: new Date().toLocaleDateString()
                    });
                    vaultBtn.textContent = 'Saved!';
                    setTimeout(() => vaultBtn.textContent = 'Save to Vault', 1500);
                };
            }

            img.parentNode.insertBefore(wrapper, img);
            wrapper.appendChild(img);
            wrapper.appendChild(toolbar);
        }
    });
}

function scrollChatToBottom() {
    const viewport = document.getElementById('chat-viewport');
    if (viewport) {
        viewport.scrollTop = viewport.scrollHeight;
    }
}

/* ==========================================================================
   4. Chat Streaming & Groq Integration
   ========================================================================== */
async function handleSendMessage() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    const image = currentAttachedImage ? currentAttachedImage.base64 : null;

    if (!text && !image) return;
    if (isGeneratingStream) return;

    // Check for /image command shortcut
    if (text.startsWith('/image ')) {
        const imagePrompt = text.replace('/image ', '').trim();
        input.value = '';
        clearAttachment();
        triggerChatImageGeneration(imagePrompt);
        return;
    }

    // Check for inline 3D natural language commands (Requirement 15)
    if (handleNaturalLanguage3DCommand(text)) {
        input.value = '';
        return;
    }

    const session = getCurrentSession();
    const userMsg = { role: 'user', content: text, image: image };
    session.messages.push(userMsg);

    if (session.messages.length === 1 && text) {
        session.title = text.slice(0, 30) + (text.length > 30 ? '...' : '');
    }

    saveSessionsToStorage();
    appendMessageToDOM('user', text, image);

    input.value = '';
    input.style.height = 'auto';
    clearAttachment();
    hideSlashPalette();

    isGeneratingStream = true;
    const assistantRow = appendMessageToDOM('assistant', '', null, true);
    const contentDiv = assistantRow.querySelector('.formatted-markdown');
    const cursor = assistantRow.querySelector('.cursor-blink');

    const selectedModel = document.getElementById('model-select').value;
    const tempSlider = document.getElementById('temp-slider');
    const temperature = tempSlider ? parseFloat(tempSlider.value) : 0.7;

    let fullAssistantReply = '';

    try {
        const response = await fetch('/api/chat/stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messages: session.messages,
                model: selectedModel,
                temperature: temperature,
                image: image
            })
        });

        if (!response.ok) {
            throw new Error(`Server returned status ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n\n');
            buffer = lines.pop();

            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const dataStr = line.replace('data: ', '').trim();
                    if (dataStr === '[DONE]') break;

                    try {
                        const parsed = JSON.parse(dataStr);
                        if (parsed.error) {
                            fullAssistantReply = `⚠️ **Error**: ${parsed.error}`;
                        } else if (parsed.content) {
                            fullAssistantReply += parsed.content;
                        }
                        if (contentDiv) {
                            contentDiv.innerHTML = formatMarkdown(fullAssistantReply);
                            enhanceRenderedElements(assistantRow, fullAssistantReply);
                        }
                        scrollChatToBottom();
                    } catch (err) {
                        console.error('Error parsing SSE event:', err);
                    }
                }
            }
        }

    } catch (e) {
        fullAssistantReply = `⚠️ **Connection Error**: ${e.message}. Check your internet or Groq API key configuration in Settings.`;
        if (contentDiv) contentDiv.innerHTML = formatMarkdown(fullAssistantReply);
    } finally {
        isGeneratingStream = false;
        if (cursor) cursor.remove();

        session.messages.push({ role: 'assistant', content: fullAssistantReply });
        saveSessionsToStorage();

        if (isAudioAssistantActive && fullAssistantReply) {
            speakAssistantText(fullAssistantReply);
        }
    }
}

/* ==========================================================================
   5. 3D Hologram Projection Workspace & Lab (Requirements 2, 3, 5, 6, 7, 8, 9, 10, 19)
   ========================================================================== */
function initHologramWorkspace() {
    const modal = document.getElementById('bot-3d-modal');
    const openBtn = document.getElementById('open-3d-bot-btn');
    const closeBtn = document.getElementById('close-3d-modal-btn');
    let engineInitialized = false;

    openBtn.onclick = () => {
        modal.style.display = 'flex';
        if (!engineInitialized) {
            setTimeout(() => {
                if (window.hologramEngine) {
                    window.hologramEngine.init('holo-three-container');
                    // Project default sports car
                    window.hologramEngine.projectObject({
                        category: 'vehicle',
                        object_name: 'Futuristic Cyber Sports Car',
                        components: ['Aerodynamic Chassis', 'Reactor Core', 'Wheels Array', 'Canopy Glass', 'Aero Spoiler'],
                        materials: 'Composite Carbon Nanotube, Aerogel Glass, Titanium Alloy Frame',
                        dimensions: 'Length: 4.5m | Width: 2.1m | Height: 1.25m',
                        functions: 'Terrestrial high-speed transit with active ion vector stabilization.'
                    });
                    updateInspectorWithObject({
                        object_name: 'Futuristic Cyber Sports Car',
                        category_title: 'Vehicle & Transport',
                        dimensions: 'Length: 4.5m | Width: 2.1m | Height: 1.25m',
                        materials: 'Composite Carbon Nanotube, Aerogel Glass, Titanium Alloy Frame',
                        components: ['Aerodynamic Chassis', 'Reactor Core', 'Wheels Array', 'Canopy Glass', 'Aero Spoiler'],
                        functions: 'Terrestrial high-speed transit with active ion vector stabilization.'
                    });
                }
                engineInitialized = true;
            }, 100);
        } else {
            setTimeout(() => {
                if (window.hologramEngine) window.hologramEngine.onResize();
            }, 50);
        }
    };

    closeBtn.onclick = () => {
        modal.style.display = 'none';
    };

    // Custom Object Input Dock & Suggestion Chips (User can enter ANY object)
    const customObjInput = document.getElementById('holo-custom-object-input');
    const projectCustomBtn = document.getElementById('holo-project-custom-btn');
    const clearInputBtn = document.getElementById('holo-clear-input-btn');

    if (customObjInput) {
        customObjInput.addEventListener('input', () => {
            if (clearInputBtn) {
                clearInputBtn.style.display = customObjInput.value.trim() ? 'block' : 'none';
            }
        });

        customObjInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const val = customObjInput.value.trim();
                if (val) projectCustomObject(val);
            }
        });
    }

    if (projectCustomBtn) {
        projectCustomBtn.onclick = () => {
            const val = customObjInput ? customObjInput.value.trim() : '';
            if (val) projectCustomObject(val);
            else if (customObjInput) customObjInput.focus();
        };
    }

    if (clearInputBtn && customObjInput) {
        clearInputBtn.onclick = () => {
            customObjInput.value = '';
            clearInputBtn.style.display = 'none';
            customObjInput.focus();
        };
    }

    // Quick Chips & Preset Buttons (Drone, Katana, Spaceship, Heart, Helmet, etc.)
    document.querySelectorAll('.holo-chip-btn, .switcher-pill').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('.holo-chip-btn, .switcher-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const name = btn.getAttribute('data-name') || btn.textContent.trim();
            if (customObjInput) {
                customObjInput.value = name;
                if (clearInputBtn) clearInputBtn.style.display = 'block';
            }
            projectCustomObject(name);
        };
    });

    // Explode / Assemble Button (Requirement 8)
    const explodeBtn = document.getElementById('holo-explode-btn');
    if (explodeBtn) {
        explodeBtn.onclick = () => {
            if (window.hologramEngine) window.hologramEngine.toggleExplode();
        };
    }

    // Auto-Orbit Toggle Button
    const orbitBtn = document.getElementById('holo-orbit-btn');
    if (orbitBtn) {
        orbitBtn.onclick = () => {
            if (window.hologramEngine) window.hologramEngine.toggleAutoRotate();
        };
    }

    // Reset View Button
    const resetBtn = document.getElementById('holo-reset-btn');
    if (resetBtn) {
        resetBtn.onclick = () => {
            if (window.hologramEngine) window.hologramEngine.resetCamera();
        };
    }

    // Camera Presets Menu (Requirement 10)
    const camBtn = document.getElementById('cam-presets-btn');
    const camMenu = document.getElementById('cam-presets-menu');
    if (camBtn && camMenu) {
        camBtn.onclick = (e) => {
            e.stopPropagation();
            camMenu.classList.toggle('open');
        };
        window.addEventListener('click', () => camMenu.classList.remove('open'));

        camMenu.querySelectorAll('button').forEach(btn => {
            btn.onclick = () => {
                const view = btn.getAttribute('data-view');
                if (window.hologramEngine) window.hologramEngine.setCameraView(view);
                camMenu.classList.remove('open');
            };
        });
    }

    // Hologram Lab 11 Visual Rendering Modes (Requirement 6)
    document.querySelectorAll('.lab-mode-pill').forEach(pill => {
        pill.onclick = () => {
            const mode = pill.getAttribute('data-mode');
            if (window.hologramEngine) window.hologramEngine.applyVisualMode(mode);
            const hudMode = document.getElementById('hud-proj-mode');
            if (hudMode) hudMode.textContent = mode.toUpperCase();
        };
    });

    // AI Inspector Drawer Toggle (Requirement 9)
    const toggleInspBtn = document.getElementById('toggle-inspector-btn');
    const closeInspBtn = document.getElementById('close-inspector-btn');
    const inspDrawer = document.getElementById('ai-inspector-drawer');
    if (toggleInspBtn && inspDrawer) {
        toggleInspBtn.onclick = () => inspDrawer.classList.toggle('open');
    }
    if (closeInspBtn && inspDrawer) {
        closeInspBtn.onclick = () => inspDrawer.classList.remove('open');
    }

    // Save to Vault Button (Requirement 13)
    const saveVaultBtn = document.getElementById('holo-save-vault-btn');
    if (saveVaultBtn) {
        saveVaultBtn.onclick = () => {
            if (window.hologramEngine && window.hologramEngine.currentObjectData) {
                saveObjectToVault({
                    name: window.hologramEngine.currentObjectData.object_name || 'Holographic Object',
                    category: window.hologramEngine.currentObjectData.category || 'generic',
                    date: new Date().toLocaleDateString(),
                    mode: window.hologramEngine.currentMode
                });
                saveVaultBtn.textContent = 'Saved to Vault!';
                setTimeout(() => saveVaultBtn.textContent = 'Save to Vault', 1500);
            }
        };
    }

    // View in AR Button (Requirement 11)
    const arBtn = document.getElementById('holo-ar-btn');
    if (arBtn) {
        arBtn.onclick = () => {
            if (navigator.xr && navigator.xr.isSessionSupported) {
                navigator.xr.isSessionSupported('immersive-ar').then(supported => {
                    if (supported) {
                        alert('Entering WebXR Augmented Reality Projection...');
                    } else {
                        alert('Augmented Reality (AR) requires a WebXR compatible mobile device with camera access. WebGL Hologram projection active.');
                    }
                }).catch(() => {
                    alert('Augmented Reality (AR) requires a WebXR compatible mobile device with camera access. WebGL Hologram projection active.');
                });
            } else {
                alert('Augmented Reality (AR) preview is ready for WebXR mobile devices. In-app interactive Hologram projection is active.');
            }
        };
    }
}

async function projectCustomObject(prompt) {
    if (!prompt || !prompt.trim()) return;
    const cleanPrompt = prompt.trim();

    // Ensure 3D modal is visible and initialized
    const modal = document.getElementById('bot-3d-modal');
    if (modal && modal.style.display !== 'flex') {
        modal.style.display = 'flex';
    }

    if (window.hologramEngine && !window.hologramEngine.scene) {
        window.hologramEngine.init('holo-three-container');
    }

    // Animate Timeline (Generate -> Analyze -> Build -> Project -> Interact)
    const setTimelineProgress = (step) => {
        for (let i = 1; i <= 5; i++) {
            const stepEl = document.getElementById(`tl-step-${i}`);
            if (stepEl) {
                stepEl.classList.toggle('completed', i < step);
                stepEl.classList.toggle('active', i === step);
            }
        }
    };

    setTimelineProgress(1);
    const activeObjNameEl = document.getElementById('holo-active-obj-name');
    if (activeObjNameEl) activeObjNameEl.textContent = `ANALYZING "${cleanPrompt.toUpperCase()}"...`;

    try {
        setTimelineProgress(2);
        const res = await fetch('/api/analyze-object', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: cleanPrompt, force_any: true })
        });
        const data = await res.json();
        const analysis = (data && data.analysis) ? data.analysis : {
            category: 'generic',
            object_name: cleanPrompt.toUpperCase(),
            components: ['Core Structure', 'Actuator Array', 'Surface Housing'],
            materials: 'Advanced Metamaterial Matrix',
            dimensions: 'Volumetric Scale: 1.8m (AI ESTIMATE)',
            functions: `Autonomous multi-vector synthesis for ${cleanPrompt}.`
        };

        setTimelineProgress(3);
        if (window.hologramEngine) {
            window.hologramEngine.projectObject(analysis);
        }

        setTimelineProgress(4);
        updateInspectorWithObject(analysis);

        const hudClass = document.getElementById('hud-obj-class');
        if (hudClass) hudClass.textContent = (analysis.category || 'OBJECT').toUpperCase();
        if (activeObjNameEl) activeObjNameEl.textContent = (analysis.object_name || cleanPrompt).toUpperCase();

        setTimeout(() => setTimelineProgress(5), 250);
    } catch (err) {
        console.error('Error synthesizing 3D object:', err);
        if (window.hologramEngine) {
            window.hologramEngine.projectObject({
                category: 'generic',
                object_name: cleanPrompt
            });
        }
        setTimelineProgress(5);
    }
}

function openHologramWorkspaceWithObject(objectData) {
    const modal = document.getElementById('bot-3d-modal');
    if (!modal) return;
    modal.style.display = 'flex';

    setTimeout(() => {
        if (window.hologramEngine) {
            window.hologramEngine.init('holo-three-container');
            window.hologramEngine.projectObject(objectData);

            document.getElementById('holo-active-obj-name').textContent = (objectData.object_name || 'AI OBJECT').toUpperCase();
            const hudClass = document.getElementById('hud-obj-class');
            if (hudClass) hudClass.textContent = (objectData.category || 'OBJECT').toUpperCase();

            updateInspectorWithObject(objectData);
        }
    }, 100);
}

function updateInspectorWithObject(data) {
    const objTypeEl = document.getElementById('insp-object-type');
    const dimEl = document.getElementById('insp-dimensions');
    const matEl = document.getElementById('insp-materials');
    const compList = document.getElementById('insp-components-list');
    const funcEl = document.getElementById('insp-functions');

    if (objTypeEl) objTypeEl.textContent = data.object_name || 'AI Concept';
    if (dimEl) dimEl.textContent = data.dimensions || 'Scale: 1.8m (AI ESTIMATE)';
    if (matEl) matEl.textContent = data.materials || 'Advanced Composite Matrix';
    if (funcEl) funcEl.textContent = data.functions || 'Autonomous capability';

    if (compList) {
        compList.innerHTML = '';
        const components = data.components || ['Main Structure', 'Core Subsystem', 'Surface Hull'];
        components.forEach(c => {
            const li = document.createElement('li');
            li.textContent = c;
            compList.appendChild(li);
        });
    }
}

/* ==========================================================================
   6. Fullscreen Image Lightbox with Zoom & Pan (Requirement 1)
   ========================================================================== */
function initImageLightbox() {
    const modal = document.getElementById('image-lightbox-modal');
    const closeBtn = document.getElementById('close-lightbox-btn');
    const imgEl = document.getElementById('lightbox-img');
    const viewport = document.getElementById('lightbox-viewport');

    if (!modal || !imgEl || !viewport) return;

    closeBtn.onclick = () => modal.style.display = 'none';

    document.getElementById('lb-zoom-in-btn').onclick = () => {
        lightboxZoom = Math.min(3.5, lightboxZoom + 0.3);
        applyLightboxTransform();
    };

    document.getElementById('lb-zoom-out-btn').onclick = () => {
        lightboxZoom = Math.max(0.6, lightboxZoom - 0.3);
        applyLightboxTransform();
    };

    document.getElementById('lb-zoom-reset-btn').onclick = () => {
        lightboxZoom = 1.0;
        lightboxPan = { x: 0, y: 0 };
        applyLightboxTransform();
    };

    // Pan dragging
    viewport.addEventListener('mousedown', (e) => {
        isPanning = true;
        panStart = { x: e.clientX - lightboxPan.x, y: e.clientY - lightboxPan.y };
    });

    window.addEventListener('mousemove', (e) => {
        if (!isPanning) return;
        lightboxPan.x = e.clientX - panStart.x;
        lightboxPan.y = e.clientY - panStart.y;
        applyLightboxTransform();
    });

    window.addEventListener('mouseup', () => {
        isPanning = false;
    });

    // Lightbox Project in 3D button
    document.getElementById('lb-project-3d-btn').onclick = () => {
        modal.style.display = 'none';
        if (currentActiveObjectData) {
            openHologramWorkspaceWithObject(currentActiveObjectData);
        }
    };

    // Lightbox Variations button
    document.getElementById('lb-variations-btn').onclick = () => {
        modal.style.display = 'none';
        const prompt = document.getElementById('lightbox-prompt-label').textContent;
        handleImageVariations(prompt);
    };

    // Lightbox Download button
    document.getElementById('lb-download-btn').onclick = () => {
        const a = document.createElement('a');
        a.href = imgEl.src;
        a.download = `kortex_artwork_${Date.now()}.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };
}

function openImageLightbox(imageUrl, promptText, objectData = null) {
    const modal = document.getElementById('image-lightbox-modal');
    const imgEl = document.getElementById('lightbox-img');
    const label = document.getElementById('lightbox-prompt-label');

    if (!modal || !imgEl) return;

    currentActiveObjectData = objectData;
    imgEl.src = imageUrl;
    if (label) label.textContent = promptText;

    lightboxZoom = 1.0;
    lightboxPan = { x: 0, y: 0 };
    applyLightboxTransform();

    modal.style.display = 'flex';
}

function applyLightboxTransform() {
    const imgEl = document.getElementById('lightbox-img');
    if (imgEl) {
        imgEl.style.transform = `translate(${lightboxPan.x}px, ${lightboxPan.y}px) scale(${lightboxZoom})`;
    }
}

/* ==========================================================================
   7. In-Chat Image Actions: Variations, Edit, Regenerate (Requirement 1)
   ========================================================================== */
function handleRegenerateImage(prompt) {
    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
        chatInput.value = `create an image of ${prompt}`;
        handleSendMessage();
    }
}

async function handleImageVariations(prompt) {
    const session = getCurrentSession();
    session.messages.push({
        role: 'user',
        content: `Create variations of: "${prompt}"`
    });
    saveSessionsToStorage();
    renderCurrentMessages();

    try {
        const res = await fetch('/api/generate-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: prompt, variation: true })
        });
        const data = await res.json();
        if (data.image_url) {
            session.messages.push({
                role: 'assistant',
                content: `🎨 **New Variation Generated!**\n\n![${prompt}](${data.image_url})\n\n<!-- KORTEX_IMAGE_META: ${JSON.stringify(data.analysis_3d || {})} -->`
            });
            saveSessionsToStorage();
            renderCurrentMessages();
        }
    } catch (err) {
        alert('Failed to generate variation: ' + err.message);
    }
}

function handleEditImagePrompt(existingPrompt) {
    const newPrompt = window.prompt('Edit Image Description:', existingPrompt);
    if (newPrompt && newPrompt.trim() !== '') {
        const chatInput = document.getElementById('chat-input');
        if (chatInput) {
            chatInput.value = `create an image of ${newPrompt.trim()}`;
            handleSendMessage();
        }
    }
}

function triggerChatImageGeneration(prompt) {
    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
        chatInput.value = `create an image of ${prompt}`;
        handleSendMessage();
    }
}

/* ==========================================================================
   8. Hologram Vault (Memory Gallery) (Requirement 13)
   ========================================================================== */
function initHologramVault() {
    const openBtn = document.getElementById('open-vault-btn');
    const modal = document.getElementById('hologram-vault-modal');
    const closeBtn = document.getElementById('close-vault-modal-btn');

    if (openBtn && modal) {
        openBtn.onclick = () => {
            renderHologramVault();
            modal.style.display = 'flex';
        };
    }
    if (closeBtn && modal) {
        closeBtn.onclick = () => modal.style.display = 'none';
    }

    updateVaultBadge();
}

function getVaultItems() {
    try {
        return JSON.parse(localStorage.getItem('kortex_hologram_vault') || '[]');
    } catch (e) {
        return [];
    }
}

function saveObjectToVault(obj) {
    const items = getVaultItems();
    items.unshift({
        id: 'vault_' + Date.now(),
        name: obj.name || 'Holographic Object',
        category: obj.category || 'generic',
        imageUrl: obj.imageUrl || '',
        date: obj.date || new Date().toLocaleDateString(),
        mode: obj.mode || 'hologram'
    });
    localStorage.setItem('kortex_hologram_vault', JSON.stringify(items));
    updateVaultBadge();
}

function deleteVaultItem(id) {
    let items = getVaultItems();
    items = items.filter(i => i.id !== id);
    localStorage.setItem('kortex_hologram_vault', JSON.stringify(items));
    renderHologramVault();
    updateVaultBadge();
}

function updateVaultBadge() {
    const badge = document.getElementById('vault-count-badge');
    if (badge) {
        const items = getVaultItems();
        badge.textContent = items.length;
    }
}

function renderHologramVault() {
    const grid = document.getElementById('vault-grid');
    const empty = document.getElementById('empty-vault-state');
    if (!grid) return;

    const items = getVaultItems();
    grid.innerHTML = '';

    if (items.length === 0) {
        if (empty) empty.style.display = 'flex';
        return;
    }
    if (empty) empty.style.display = 'none';

    const icons = { vehicle: '🏎️', robot: '🤖', electronics: '📱', furniture: '🪑', sneaker: '👟', headphones: '🎧', architecture: '🏢', generic: '💠' };

    items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'vault-card';

        const icon = icons[item.category] || '💠';

        card.innerHTML = `
            <div class="vault-thumb">
                <span>${icon}</span>
                <span class="vault-badge">${item.category.toUpperCase()}</span>
            </div>
            <div class="vault-info">
                <span class="vault-title">${escapeHtml(item.name)}</span>
                <span class="vault-date">Created ${item.date}</span>
            </div>
            <div class="vault-actions">
                <button class="vault-open-btn">PROJECT IN 3D</button>
                <button class="vault-delete-btn" title="Delete">&times;</button>
            </div>
        `;

        card.querySelector('.vault-open-btn').onclick = () => {
            document.getElementById('hologram-vault-modal').style.display = 'none';
            openHologramWorkspaceWithObject({
                category: item.category,
                object_name: item.name
            });
        };

        card.querySelector('.vault-delete-btn').onclick = () => deleteVaultItem(item.id);

        grid.appendChild(card);
    });
}

/* ==========================================================================
   9. Natural Language & Voice 3D Commands (Requirements 14 & 15)
   ========================================================================== */
function handleNaturalLanguage3DCommand(text) {
    if (!text || !window.hologramEngine) return false;
    const t = text.toLowerCase().trim();

    // Natural Language / Voice Command to Project ANY Object directly:
    const projectMatch = t.match(/^(?:please\s+)?(?:project|show(?:\s+me)?\s+hologram\s+of|hologram\s+of|3d\s+model\s+of|render\s+3d\s+of|open\s+3d\s+of)\s+(?:a|an|the)?\s*([a-z0-9\s\-_]+)$/i);
    if (projectMatch && projectMatch[1]) {
        const objName = projectMatch[1].trim();
        projectCustomObject(objName);
        showVoiceCommandAck(`PROJECTING 3D: ${objName.toUpperCase()}`);
        return true;
    }

    const commands = [
        { regex: /\b(explode|exploded view|disassemble|separate)\b/, action: () => window.hologramEngine.toggleExplode(), label: 'EXPLODED VIEW ACTIVATED' },
        { regex: /\b(assemble|reassemble|unify|return to original)\b/, action: () => { if (window.hologramEngine.isExploded) window.hologramEngine.toggleExplode(); }, label: 'MODEL ASSEMBLED' },
        { regex: /\b(wireframe|wire frame)\b/, action: () => window.hologramEngine.applyVisualMode('wireframe'), label: 'WIREFRAME LAB MODE' },
        { regex: /\b(x-?ray|transparent|transparency)\b/, action: () => window.hologramEngine.applyVisualMode('xray'), label: 'X-RAY SCAN MODE' },
        { regex: /\b(blueprint|cad)\b/, action: () => window.hologramEngine.applyVisualMode('blueprint'), label: 'BLUEPRINT CAD MODE' },
        { regex: /\b(thermal|infrared)\b/, action: () => window.hologramEngine.applyVisualMode('thermal'), label: 'THERMAL SPECTRUM' },
        { regex: /\b(night vision|green radar)\b/, action: () => window.hologramEngine.applyVisualMode('night_vision'), label: 'NIGHT VISION MODE' },
        { regex: /\b(rotate|spin|orbit)\b/, action: () => window.hologramEngine.toggleAutoRotate(), label: 'AUTO-ORBIT TOGGLED' },
        { regex: /\b(reset|center)\b/, action: () => window.hologramEngine.resetCamera(), label: 'CAMERA RESET' },
        { regex: /\b(front view|show front)\b/, action: () => window.hologramEngine.setCameraView('front'), label: 'CAMERA: FRONT VIEW' },
        { regex: /\b(top view|show top)\b/, action: () => window.hologramEngine.setCameraView('top'), label: 'CAMERA: TOP VIEW' }
    ];

    for (const cmd of commands) {
        if (cmd.regex.test(t)) {
            cmd.action();
            showVoiceCommandAck(cmd.label);
            return true;
        }
    }
    return false;
}

function showVoiceCommandAck(text) {
    const banner = document.getElementById('voice-cmd-banner');
    const label = document.getElementById('voice-cmd-ack-text');
    if (banner && label) {
        label.textContent = text;
        banner.style.display = 'flex';
        setTimeout(() => banner.style.display = 'none', 2500);
    }
}

/* ==========================================================================
   10. Inbuilt Audio Assistant (Text-to-Speech)
   ========================================================================== */
function initSpeechSynthesis() {
    if (!('speechSynthesis' in window)) return;

    function populateVoices() {
        speechVoices = speechSynth.getVoices();
        const voiceSelect = document.getElementById('voice-select');
        if (!voiceSelect) return;

        voiceSelect.innerHTML = '';
        speechVoices.forEach((voice, i) => {
            const option = document.createElement('option');
            option.value = i;
            option.textContent = `${voice.name} (${voice.lang})${voice.default ? ' — DEFAULT' : ''}`;
            voiceSelect.appendChild(option);
            if (voice.lang.includes('en') && (voice.name.includes('Natural') || voice.name.includes('Google') || voice.default)) {
                selectedVoice = voice;
                option.selected = true;
            }
        });
    }

    populateVoices();
    if (speechSynth.onvoiceschanged !== undefined) {
        speechSynth.onvoiceschanged = populateVoices;
    }
}

function toggleAudioAssistant() {
    isAudioAssistantActive = !isAudioAssistantActive;
    const btn = document.getElementById('audio-assistant-toggle');
    const label = document.getElementById('audio-status-text');

    if (btn && label) {
        if (isAudioAssistantActive) {
            btn.classList.add('active');
            label.textContent = 'Audio Assistant ON';
        } else {
            btn.classList.remove('active', 'speaking');
            label.textContent = 'Audio Off';
            stopSpeaking();
        }
    }
}

function speakAssistantText(markdownText) {
    if (!speechSynth) return;

    let cleanText = markdownText
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/```[\s\S]*?```/g, 'Code block omitted.')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/[*#_~>]/g, '')
        .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
        .trim();

    if (!cleanText) return;
    stopSpeaking();

    currentSpeechUtterance = new SpeechSynthesisUtterance(cleanText);

    const voiceSelect = document.getElementById('voice-select');
    if (voiceSelect && speechVoices[voiceSelect.value]) {
        currentSpeechUtterance.voice = speechVoices[voiceSelect.value];
    } else if (selectedVoice) {
        currentSpeechUtterance.voice = selectedVoice;
    }

    currentSpeechUtterance.rate = 1.05;
    currentSpeechUtterance.pitch = 1.0;

    const toggleBtn = document.getElementById('audio-assistant-toggle');
    currentSpeechUtterance.onstart = () => {
        if (toggleBtn) toggleBtn.classList.add('speaking');
    };
    currentSpeechUtterance.onend = () => {
        if (toggleBtn) toggleBtn.classList.remove('speaking');
    };
    currentSpeechUtterance.onerror = () => {
        if (toggleBtn) toggleBtn.classList.remove('speaking');
    };

    speechSynth.speak(currentSpeechUtterance);
}

function stopSpeaking() {
    if (speechSynth && speechSynth.speaking) {
        speechSynth.cancel();
    }
    const toggleBtn = document.getElementById('audio-assistant-toggle');
    if (toggleBtn) toggleBtn.classList.remove('speaking');
}

/* ==========================================================================
   11. Voice Input (Speech Recognition & Voice Commands)
   ========================================================================== */
function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        speechRecognizer = new SpeechRecognition();
        speechRecognizer.continuous = false;
        speechRecognizer.interimResults = true;
        speechRecognizer.lang = 'en-US';

        speechRecognizer.onstart = () => {
            isRecording = true;
            updateRecordingUI(true);
        };

        speechRecognizer.onresult = (event) => {
            let interimTranscript = '';
            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    const finalTranscript = event.results[i][0].transcript;
                    // Check if final transcript is a voice command
                    if (handleNaturalLanguage3DCommand(finalTranscript)) {
                        stopVoiceRecording();
                        return;
                    }
                    const input = document.getElementById('chat-input');
                    if (input) {
                        input.value = (input.value ? input.value + ' ' : '') + finalTranscript;
                    }
                } else {
                    interimTranscript += event.results[i][0].transcript;
                }
            }
            const statusLabel = document.getElementById('mic-status-label');
            if (statusLabel && interimTranscript) {
                statusLabel.textContent = `"${interimTranscript}"`;
            }
        };

        speechRecognizer.onerror = () => stopVoiceRecording();
        speechRecognizer.onend = () => stopVoiceRecording();
    }
}

function startVoiceRecording() {
    if (isRecording) {
        stopVoiceRecording();
        return;
    }
    if (speechRecognizer) {
        try { speechRecognizer.start(); } catch (e) { startMediaRecorderFallback(); }
    } else {
        startMediaRecorderFallback();
    }
}

function stopVoiceRecording() {
    isRecording = false;
    updateRecordingUI(false);
    if (speechRecognizer) {
        try { speechRecognizer.stop(); } catch (e) {}
    }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
    }
}

function updateRecordingUI(active) {
    const micBtn = document.getElementById('voice-input-btn');
    const banner = document.getElementById('mic-status-banner');
    const label = document.getElementById('mic-status-label');

    if (micBtn) micBtn.classList.toggle('active', active);
    if (banner) {
        banner.style.display = active ? 'flex' : 'none';
        if (label) label.textContent = 'Listening... Speak now';
    }
}

async function startMediaRecorderFallback() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        recordedAudioChunks = [];

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) recordedAudioChunks.push(e.data);
        };

        mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(recordedAudioChunks, { type: 'audio/webm' });
            stream.getTracks().forEach(track => track.stop());

            const formData = new FormData();
            formData.append('audio', audioBlob, 'recording.webm');

            const statusLabel = document.getElementById('mic-status-label');
            if (statusLabel) statusLabel.textContent = 'Transcribing with Groq Whisper...';

            try {
                const res = await fetch('/api/transcribe', { method: 'POST', body: formData });
                const data = await res.json();
                if (data.text) {
                    if (!handleNaturalLanguage3DCommand(data.text)) {
                        const input = document.getElementById('chat-input');
                        if (input) input.value = (input.value ? input.value + ' ' : '') + data.text;
                    }
                }
            } catch (err) {
                console.error('Whisper error:', err);
            } finally {
                updateRecordingUI(false);
            }
        };

        mediaRecorder.start();
        isRecording = true;
        updateRecordingUI(true);
    } catch (err) {
        alert('Microphone access was denied or is not supported.');
        updateRecordingUI(false);
    }
}

/* ==========================================================================
   12. Image Attachment & Slash Commands
   ========================================================================== */
function handleImageSelect(file) {
    if (!file || !file.type.startsWith('image/')) {
        alert('Please select a valid image file.');
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        currentAttachedImage = {
            base64: e.target.result,
            filename: file.name
        };

        const preview = document.getElementById('attachment-preview');
        const thumb = document.getElementById('preview-thumbnail');
        const nameEl = document.getElementById('preview-file-name');

        if (preview && thumb && nameEl) {
            thumb.src = currentAttachedImage.base64;
            nameEl.textContent = file.name;
            preview.style.display = 'flex';
        }
        document.getElementById('chat-input').focus();
    };
    reader.readAsDataURL(file);
}

function clearAttachment() {
    currentAttachedImage = null;
    const preview = document.getElementById('attachment-preview');
    const fileInput = document.getElementById('file-input');
    if (preview) preview.style.display = 'none';
    if (fileInput) fileInput.value = '';
}

function initEventListeners() {
    document.getElementById('new-chat-btn').onclick = createNewSession;

    document.getElementById('clear-all-history').onclick = () => {
        if (confirm('Clear all conversation history?')) {
            chatSessions = [];
            localStorage.removeItem('kortex_chat_sessions');
            createNewSession();
        }
    };

    const sidebar = document.getElementById('sidebar');
    const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
    const closeSidebarBtn = document.getElementById('close-sidebar-btn');

    if (toggleSidebarBtn) {
        toggleSidebarBtn.onclick = () => {
            sidebar.classList.toggle('closed');
            sidebar.classList.toggle('open');
        };
    }
    if (closeSidebarBtn) {
        closeSidebarBtn.onclick = () => {
            sidebar.classList.add('closed');
            sidebar.classList.remove('open');
        };
    }

    document.getElementById('audio-assistant-toggle').onclick = toggleAudioAssistant;
    document.getElementById('voice-input-btn').onclick = startVoiceRecording;
    document.getElementById('stop-recording-btn').onclick = stopVoiceRecording;

    const fileInput = document.getElementById('file-input');
    document.getElementById('attach-img-btn').onclick = () => fileInput.click();
    fileInput.onchange = (e) => {
        if (e.target.files && e.target.files[0]) {
            handleImageSelect(e.target.files[0]);
        }
    };

    document.getElementById('remove-attachment-btn').onclick = clearAttachment;

    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    sendBtn.onclick = handleSendMessage;

    chatInput.addEventListener('input', () => {
        chatInput.style.height = 'auto';
        chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + 'px';

        const val = chatInput.value;
        if (val === '/' || val.startsWith('/')) {
            showSlashPalette();
        } else {
            hideSlashPalette();
        }
    });

    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        } else if (e.key === 'Escape') {
            hideSlashPalette();
        }
    });

    document.querySelectorAll('.slash-item').forEach(item => {
        item.onclick = () => {
            const cmd = item.getAttribute('data-cmd');
            chatInput.value = cmd + ' ';
            chatInput.focus();
            hideSlashPalette();
        };
    });

    document.querySelectorAll('.prompt-card').forEach(card => {
        card.onclick = () => {
            const prompt = card.getAttribute('data-prompt');
            chatInput.value = prompt;
            chatInput.focus();
        };
    });

    // Image Studio Modal
    const imgModal = document.getElementById('img-gen-modal');
    const openImgBtn = document.getElementById('open-img-gen-btn');
    const closeImgBtn = document.getElementById('close-img-modal-btn');

    openImgBtn.onclick = () => imgModal.style.display = 'flex';
    closeImgBtn.onclick = () => imgModal.style.display = 'none';

    document.querySelectorAll('.preset-pill').forEach(pill => {
        pill.onclick = () => {
            document.querySelectorAll('.preset-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
        };
    });

    document.getElementById('trigger-gen-image-btn').onclick = handleImageGenerationStudio;

    // Settings Modal
    const settingsModal = document.getElementById('settings-modal');
    const openSettingsBtn = document.getElementById('open-settings-btn');
    const navSettingsBtn = document.getElementById('nav-settings-btn');
    const closeSettingsBtn = document.getElementById('close-settings-modal-btn');

    const openSettings = () => settingsModal.style.display = 'flex';
    openSettingsBtn.onclick = openSettings;
    navSettingsBtn.onclick = openSettings;
    closeSettingsBtn.onclick = () => settingsModal.style.display = 'none';
    document.getElementById('save-settings-btn').onclick = saveSettings;

    const keyInput = document.getElementById('groq-api-key-input');
    document.getElementById('toggle-key-visibility').onclick = () => {
        keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
    };

    const tempSlider = document.getElementById('temp-slider');
    const tempVal = document.getElementById('temp-value');
    if (tempSlider && tempVal) {
        tempSlider.oninput = () => tempVal.textContent = tempSlider.value;
    }

    window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            createNewSession();
        }
    });
}

function showSlashPalette() {
    const palette = document.getElementById('slash-palette');
    if (palette) palette.style.display = 'flex';
}

function hideSlashPalette() {
    const palette = document.getElementById('slash-palette');
    if (palette) palette.style.display = 'none';
}

/* ==========================================================================
   13. Settings & API Verification
   ========================================================================== */
async function checkApiStatus() {
    try {
        const res = await fetch('/api/status');
        const data = await res.json();
        const dot = document.getElementById('key-status-dot');
        const keyInput = document.getElementById('groq-api-key-input');
        const modelSelect = document.getElementById('model-select');
        const activeModelBadge = document.getElementById('active-model-name');

        if (data.models && data.models.length > 0 && modelSelect) {
            const currentVal = modelSelect.value;
            modelSelect.innerHTML = '';
            data.models.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m.id;
                opt.textContent = m.name;
                if (m.id === data.default_model || m.id === currentVal) {
                    opt.selected = true;
                }
                modelSelect.appendChild(opt);
            });
            const selectedOpt = modelSelect.options[modelSelect.selectedIndex];
            if (activeModelBadge && selectedOpt) {
                activeModelBadge.textContent = selectedOpt.text.split('(')[0].trim();
            }
        }

        if (data.has_key) {
            if (dot) {
                dot.className = 'status-indicator status-ready';
                dot.title = 'Groq API Key Configured';
            }
            if (keyInput && data.masked_key) {
                keyInput.placeholder = data.masked_key;
            }
        } else {
            if (dot) {
                dot.className = 'status-indicator status-warning';
                dot.title = 'Groq API Key Missing';
            }
        }
    } catch (e) {
        console.warn('API status check error:', e);
    }
}

async function saveSettings() {
    const keyInput = document.getElementById('groq-api-key-input');
    const newKey = keyInput.value.trim();
    const statusMsg = document.getElementById('settings-status-msg');

    if (!newKey) {
        statusMsg.className = 'status-msg error';
        statusMsg.textContent = 'Please enter a valid Groq API key';
        return;
    }

    try {
        const res = await fetch('/api/save-key', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ api_key: newKey })
        });

        const data = await res.json();
        if (data.success) {
            statusMsg.className = 'status-msg success';
            statusMsg.textContent = 'Key saved to .env! Ready to solve.';
            checkApiStatus();
            setTimeout(() => {
                document.getElementById('settings-modal').style.display = 'none';
                statusMsg.style.display = 'none';
                keyInput.value = '';
            }, 1200);
        } else {
            statusMsg.className = 'status-msg error';
            statusMsg.textContent = data.error || 'Failed to save key';
        }
    } catch (e) {
        statusMsg.className = 'status-msg error';
        statusMsg.textContent = 'Error saving key: ' + e.message;
    }
}

async function handleImageGenerationStudio() {
    const promptInput = document.getElementById('img-gen-prompt');
    const rawPrompt = promptInput.value.trim();
    if (!rawPrompt) {
        alert('Please enter a description for the image to generate.');
        return;
    }

    const activePreset = document.querySelector('.preset-pill.active');
    const presetSuffix = activePreset ? activePreset.getAttribute('data-preset') : '';
    const fullPrompt = `${rawPrompt}, ${presetSuffix}`;

    const resultBox = document.getElementById('gen-result-container');
    const imgPreview = document.getElementById('generated-img-preview');
    const spinner = document.getElementById('img-gen-spinner');

    resultBox.style.display = 'flex';
    spinner.style.display = 'flex';
    imgPreview.style.opacity = '0.3';

    try {
        const res = await fetch('/api/generate-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: fullPrompt })
        });

        const data = await res.json();
        if (data.image_url) {
            const preloader = new Image();
            preloader.src = data.image_url;
            preloader.onload = () => {
                imgPreview.src = data.image_url;
                imgPreview.style.opacity = '1';
                spinner.style.display = 'none';

                document.getElementById('download-gen-img-btn').onclick = () => {
                    const a = document.createElement('a');
                    a.href = data.image_url;
                    a.target = '_blank';
                    a.download = `kortex_${Date.now()}.jpg`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                };

                document.getElementById('send-img-to-chat-btn').onclick = () => {
                    document.getElementById('img-gen-modal').style.display = 'none';
                    const session = getCurrentSession();
                    session.messages.push({
                        role: 'assistant',
                        content: `Generated artwork for: **"${rawPrompt}"**\n\n![${rawPrompt}](${data.image_url})\n\n<!-- KORTEX_IMAGE_META: ${JSON.stringify(data.analysis_3d || {})} -->`
                    });
                    saveSessionsToStorage();
                    renderCurrentMessages();
                };
            };
        } else {
            throw new Error(data.error || 'Failed to generate image');
        }
    } catch (err) {
        alert(`Image generation failed: ${err.message}`);
        spinner.style.display = 'none';
    }
}

// Helpers
function isPromptSuitableFor3D(text) {
    if (!text) return false;
    const keywords = ['car', 'sports car', 'vehicle', 'motorcycle', 'bike', 'jet', 'spaceship', 'robot', 'mech', 'drone', 'phone', 'computer', 'laptop', 'gadget', 'chair', 'table', 'furniture', 'sneaker', 'shoe', 'headphone', 'headphones', 'building', 'tower', 'dragon', 'creature', 'animal', 'tool', 'product', 'helmet', 'sword'];
    const t = text.toLowerCase();
    return keywords.some(k => t.includes(k));
}

function getCategoryFromPrompt(text) {
    if (!text) return 'generic';
    const t = text.toLowerCase();
    if (t.includes('drone') || t.includes('quadcopter') || t.includes('uav')) return 'drone';
    if (t.includes('sword') || t.includes('katana') || t.includes('blade') || t.includes('gun') || t.includes('rifle') || t.includes('weapon')) return 'weapon';
    if (t.includes('spaceship') || t.includes('spacecraft') || t.includes('rocket') || t.includes('shuttle') || t.includes('starship')) return 'spaceship';
    if (t.includes('heart') || t.includes('cardio') || t.includes('organ') || t.includes('bionic')) return 'heart';
    if (t.includes('helmet') || t.includes('visor') || t.includes('headset') || t.includes('vr')) return 'helmet';
    if (t.includes('satellite') || t.includes('probe') || t.includes('station')) return 'satellite';
    if (t.includes('watch') || t.includes('smartwatch') || t.includes('timepiece')) return 'watch';
    if (t.includes('laptop') || t.includes('notebook') || t.includes('cyberdeck')) return 'laptop';
    if (t.includes('car') || t.includes('vehicle') || t.includes('bike') || t.includes('truck')) return 'vehicle';
    if (t.includes('robot') || t.includes('mech') || t.includes('android')) return 'robot';
    if (t.includes('phone') || t.includes('computer') || t.includes('gadget')) return 'electronics';
    if (t.includes('chair') || t.includes('furniture') || t.includes('table')) return 'furniture';
    if (t.includes('sneaker') || t.includes('shoe')) return 'sneaker';
    if (t.includes('headphone') || t.includes('earphone')) return 'headphones';
    if (t.includes('building') || t.includes('tower')) return 'architecture';
    return 'dynamic_ai';
}

function escapeHtml(string) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return String(string).replace(/[&<>"']/g, m => map[m]);
}

String.prototype.capitalize = function() {
    return this.charAt(0).toUpperCase() + this.slice(1);
};
