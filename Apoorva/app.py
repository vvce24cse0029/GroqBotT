import os
import re
import json
import time
import base64
import urllib.parse
from flask import Flask, render_template, request, jsonify, Response, stream_with_context
from dotenv import load_dotenv

# Load environment variables
load_dotenv(override=True)

app = Flask(__name__)
app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', 'kortex-ai-secret-neural-2026')

DEFAULT_CHAT_MODEL = "qwen/qwen3.8-27b"
AUDIO_MODEL = "whisper-large-v3"

IMAGE_INTENT_PATTERNS = [
    r'^\s*(?:/image)\s+(.*)',
    r'^\s*(?:please\s+)?(?:create|generate|make|draw|show\s+me|produce|render|paint|sketch)\s+(?:an?\s+)?(?:image|picture|photo|illustration|art|visual|drawing|wallpaper|graphic|portrait)\s+(?:of|about|depicting|showing|with)?\s*(.*)',
    r'^\s*(?:draw|paint|sketch)\s+(?:me\s+)?(?:an?\s+)?(.*)',
    r'^\s*(?:picture|image|photo)\s+of\s+(.*)'
]

OBJECT_3D_CATEGORIES = {
    "vehicle": {
        "keywords": ["car", "sports car", "supercar", "vehicle", "automobile", "motorcycle", "bike", "rover", "truck", "van", "hovercraft", "hypercar"],
        "name": "Vehicle & Transport",
        "components": ["Aerodynamic Body Chassis", "Engine & Reactor Core", "Wheel & Suspension Array", "Cockpit Canopy Glass", "Active Aero Spoiler", "Twin Plasma Exhausts"],
        "materials": "Composite Carbon Nanotube, Electro-reactive Aerogel Glass, Titanium Alloy Frame",
        "dimensions": "Length: 4.5m | Width: 2.1m | Height: 1.25m (AI ESTIMATE)",
        "functions": "Terrestrial high-speed transit with dynamic downforce vector stabilization."
    },
    "drone": {
        "keywords": ["drone", "quadcopter", "uav", "hexacopter", "multirotor", "air drone", "surveillance drone", "hoverbot", "flyer"],
        "name": "Aerial Drone & UAV System",
        "components": ["Carbon-Fiber Airframe", "4x Brushless Rotor Motors", "4x Aerodynamic Rotor Discs", "4K Gimbal Camera Sensor", "Graphene Flight Battery", "Dual High-Gain Antennas"],
        "materials": "Toray Carbon Fiber Weave, Coreless High-RPM Motors, Optical Sapphire Glass",
        "dimensions": "Wingspan: 48cm | Height: 18cm | Weight: 850g (AI ESTIMATE)",
        "functions": "Autonomous GPS waypoint navigation, 360-degree obstacle avoidance, and 8K stabilized telemetry."
    },
    "weapon": {
        "keywords": ["weapon", "sword", "katana", "blade", "saber", "lightsaber", "gun", "rifle", "blaster", "cannon", "pistol", "dagger", "axe", "shield", "spear"],
        "name": "Energy Weapon & Tactile Blade",
        "components": ["High-Frequency Energy Blade", "Magnetic Containment Rails", "Plasma Emitter Chamber", "Ergonomic Composite Hilt", "Tactical Crossguard", "Quantum Power Cell"],
        "materials": "Tungsten-Carbide Superalloy, Magnetic Induction Wiring, High-Density Polymer",
        "dimensions": "Length: 105cm | Width: 8cm | Weight: 1.2kg (AI ESTIMATE)",
        "functions": "High-frequency molecular cleavage and directed kinetic energy discharge."
    },
    "spaceship": {
        "keywords": ["spaceship", "spacecraft", "starship", "rocket", "shuttle", "fighter", "jet", "aircraft", "aerospace", "mothership", "orbiter", "cruiser"],
        "name": "Interstellar Vessel & Spacecraft",
        "components": ["Delta Composite Fuselage", "Sub-Light Ion Thrusters", "Pressurized Cockpit Canopy", "Twin Hyper-Drive Nacelles", "Active Shield Deflector Ring", "Dorsal Stabilizer Fin"],
        "materials": "Thermal Protection Tiles, Titanium-Aluminide Alloy, Polycarbonate Canopy",
        "dimensions": "Length: 28m | Wingspan: 19m | Height: 7.5m (AI ESTIMATE)",
        "functions": "Atmospheric re-entry capability, sub-warp velocity propulsion, and localized deflector shielding."
    },
    "watch": {
        "keywords": ["watch", "smartwatch", "timepiece", "chronometer", "wristband", "bracelet", "wearable"],
        "name": "Cybernetic Chronometer & Wearable",
        "components": ["Sapphire Crystal Screen", "Titanium Unibody Case", "Tactile Crown Dial & Sensor", "Magnetic Link Strap", "Optical Bio-Sensor Array"],
        "materials": "Grade 5 Titanium, Sapphire Crystal, Fluoroelastomer Band",
        "dimensions": "Diameter: 44mm | Thickness: 10.7mm | Weight: 52g (AI ESTIMATE)",
        "functions": "Continuous cardiovascular telemetry, neural link synchronization, and tactile haptic response."
    },
    "helmet": {
        "keywords": ["helmet", "visor", "mask", "headset", "vr", "goggles", "headgear", "cyber helmet"],
        "name": "Tactical HUD Helmet & Visor",
        "components": ["Impact Composite Shell", "Panoramic Holographic Visor", "Internal Respiratory Filter", "Dual Acoustic Comms Pods", "Padded Memory Liner", "Magnetic Chin Collar"],
        "materials": "Aramid Fiber Carbon Composite, Photochromic Polycarbonate, Neoprene Liner",
        "dimensions": "Height: 28cm | Width: 26cm | Depth: 32cm (AI ESTIMATE)",
        "functions": "Full environmental protection, real-time tactical augmented reality HUD, and pressurized air filtration."
    },
    "heart": {
        "keywords": ["heart", "organ", "bionic heart", "cardiac", "lung", "skull", "brain", "anatomy", "prosthetic"],
        "name": "Bionic Cardiovascular Organ",
        "components": ["Vascular Muscle Core", "Superior Vena Cava Conduit", "Aortic Arch Manifold", "Quad-Chamber Pumping Unit", "Electromechanical Valve Rings", "Auxiliary Power Interface"],
        "materials": "Biocompatible Silicone, Medical Titanium 6Al-4V, Piezoelectric Actuators",
        "dimensions": "Height: 14cm | Width: 10cm | Weight: 420g (AI ESTIMATE)",
        "functions": "Continuous dynamic pulse circulation, self-regulating hydraulic flow, and bio-electric recharge."
    },
    "satellite": {
        "keywords": ["satellite", "probe", "station", "space station", "orbiter", "telescope", "antenna dish"],
        "name": "Orbital Telecommunications Satellite",
        "components": ["Spacecraft Core Bus", "Articulated Solar Arrays", "High-Gain Parabolic Dish", "Deployable Magnetometer Mast", "Reaction Wheel Module", "Hydrazine RCS Thrusters"],
        "materials": "Gold Kapton Thermal Foil, Carbon-Fiber Honeycomb, Silicon Solar Cells",
        "dimensions": "Bus: 1.8m x 1.8m | Solar Span: 6.2m | Mass: 450kg (AI ESTIMATE)",
        "functions": "Geostationary orbital stabilization, ultra-wideband deep-space relay, and stellar attitude control."
    },
    "laptop": {
        "keywords": ["laptop", "computer", "notebook", "terminal", "pc", "workstation", "cyberdeck"],
        "name": "Cyberdeck & Portable Workstation",
        "components": ["Ultra-Slim Keyboard Deck", "High-Refresh OLED Display Lid", "Dual Friction Hinge Bar", "Glass Precision Trackpad", "Dual Cooling Vapor Exhausts"],
        "materials": "CNC Milled Aluminum, Magnesium Alloy, Tempered Gorilla Glass",
        "dimensions": "Width: 31cm | Depth: 22cm | Thickness: 14mm | Weight: 1.3kg (AI ESTIMATE)",
        "functions": "High-density neural network execution, cryptographic encryption, and thermal vapor-chamber dissipation."
    },
    "robot": {
        "keywords": ["robot", "mech", "android", "cyborg", "droid", "automaton", "humanoid", "exoskeleton", "mecha", "gundam"],
        "name": "Robotics & Artificial Being",
        "components": ["Optic Sensor Visor", "Thoracic Fusion Core", "Articulated Hydraulic Arms", "Bipedal Actuator Limbs", "Neural Processing Node", "Vector Propulsion Thrusters"],
        "materials": "Reinforced Graphene Exoskeleton, Neodymium Servomotors, Silicon-Carbide Optics",
        "dimensions": "Height: 1.95m | Width: 0.85m | Depth: 0.65m (AI ESTIMATE)",
        "functions": "Autonomous multi-terrain reconnaissance, physical manipulation, and cognitive computation."
    },
    "electronics": {
        "keywords": ["phone", "smartphone", "tablet", "console", "gadget", "device", "camera", "smart phone"],
        "name": "Consumer Electronics & Smart Devices",
        "components": ["Quantum OLED Display", "Unibody Titanium Chassis", "Superconducting SoC Chipset", "Graphene Fast-Charge Battery", "Multi-Aperture Optics Array", "Haptic Resonator Matrix"],
        "materials": "Corning Ceramic Shield Glass, Aerospace Aluminium 7075, Gold-plated Circuit Traces",
        "dimensions": "Length: 160mm | Width: 75mm | Thickness: 8.2mm (AI ESTIMATE)",
        "functions": "Sub-millisecond holographic communication, neural interface sync, and biometric authentication."
    },
    "furniture": {
        "keywords": ["chair", "table", "desk", "sofa", "couch", "bench", "lamp", "stool", "bed", "furniture", "armchair"],
        "name": "Ergonomic Furniture & Living",
        "components": ["Contoured Seat Base", "Adaptive Lumbar Backrest", "Class-4 Hydraulic Gas Piston", "Multi-Axis 4D Armrests", "Reinforced 5-Star Caster Base"],
        "materials": "Breathable Elastomeric Mesh, Cold-cured High-Density Foam, Die-cast Aluminum Base",
        "dimensions": "Height: 1.25m | Seat Width: 0.52m | Base Diameter: 0.7m (AI ESTIMATE)",
        "functions": "Dynamic spinal alignment, active weight distribution, and zero-gravity recline support."
    },
    "sneaker": {
        "keywords": ["sneaker", "shoe", "footwear", "boot", "kicks", "runner", "trainer"],
        "name": "Footwear & Wearable Tech",
        "components": ["High-traction Rubber Outsole", "Nitrogen-infused Cushion Midsole", "Breathable Engineered Knit Upper", "Reinforced TPU Lacing Cage", "Molded Heel Counter"],
        "materials": "Recycled Polymer Flyknit, Energy-return Foam, Thermoplastic Polyurethane",
        "dimensions": "Length: 30cm | Width: 11cm | Height: 14cm (AI ESTIMATE)",
        "functions": "Kinetic shock absorption, energy return rebound, and biomechanical foot stabilization."
    },
    "headphones": {
        "keywords": ["headphone", "headphones", "headset", "earphones", "earphone", "audio", "earbuds"],
        "name": "Acoustic Audio Product",
        "components": ["Ergonomic Padded Headband", "Dual 50mm Beryllium Drivers", "Acoustically Sealed Earcups", "Gimbal Swivel Yokes", "Memory Foam Ear Cushions"],
        "materials": "Brushed Magnesium-Aluminum, Memory Foam with Protein Leather, OFC Copper Voice Coils",
        "dimensions": "Height: 20cm | Earcup Diameter: 9cm | Weight: 280g (AI ESTIMATE)",
        "functions": "High-resolution spatial audio rendering, hybrid active noise cancellation, and lossless transmission."
    },
    "architecture": {
        "keywords": ["building", "tower", "skyscraper", "house", "villa", "pavilion", "bridge", "structure", "stadium", "architecture"],
        "name": "Architectural Structure",
        "components": ["Reinforced Subterranean Podium", "Central Cantilever Core", "Curtain Glass Facade Modules", "Observation Sky-Deck", "Communications Spire Mast"],
        "materials": "Post-tensioned Structural Concrete, Low-E Double Glazed Glass, High-tensile Steel Trusses",
        "dimensions": "Height: 180m | Base Footprint: 45m x 45m (AI ESTIMATE)",
        "functions": "Mixed-use sustainable vertical urbanism with solar harvesting integrated facade."
    },
    "tool": {
        "keywords": ["tool", "wrench", "hammer", "drill", "microscope", "telescope", "instrument", "apparatus"],
        "name": "Technical Tool & Instrument",
        "components": ["High-torque Motor Casing", "Ergonomic Grip Handle", "Precision Chuck Assembly", "Removable Battery Pack", "Illumination Worklight LED"],
        "materials": "Impact-resistant Glass-filled Nylon, Hardened High-Speed Steel, Rubberized Overmold",
        "dimensions": "Length: 22cm | Height: 19cm | Weight: 1.4kg (AI ESTIMATE)",
        "functions": "Rotary kinetic torque delivery with variable electronic speed regulation."
    },
    "character": {
        "keywords": ["character", "creature", "dragon", "monster", "warrior", "knight", "alien", "hero", "avatar", "person", "cat", "dog", "tiger", "lion", "animal", "bird", "skull"],
        "name": "Character & Organic Being",
        "components": ["Cranial Sensorium", "Main Torso Chassis", "Articulated Locomotion Limbs", "Surface Armor / Dermal Integument", "Neural Autonomic Core"],
        "materials": "Biomimetic Dermal Carapace, Flexor Muscle Fibers, Neural Matrix",
        "dimensions": "Volumetric Scale: 1.8m Equivalent (AI ESTIMATE)",
        "functions": "Autonomous bio-kinetic locomotion, sensory perception, and dynamic environmental response."
    }
}

SYSTEM_PROMPT = """You are KORTEX, an advanced, next-generation AI copilot and ultra-efficient problem solver.
You can answer any question, solve any technical problem, write robust code, create plans, analyze data, and build anything the user asks for.

CORE PRINCIPLES:
1. MOST FEASIBLE SOLUTION FIRST: Always provide the most direct, practical, and highest-impact solution right away.
2. ANSWER ANY QUESTION: Whether programming, mathematics, science, architecture, creative writing, research, or daily workflows, provide complete, accurate, and insightful answers.
3. STRUCTURED & CLEAR: Use clean markdown, bullet points, headers, bold key phrases, and formatted code blocks with language tags.
4. CODE & TECHNICAL TASKS: Write complete, copy-pasteable code with brief explanations of how and why it works.
5. FAST & DIRECT: Avoid unnecessary corporate disclaimers or repetitive filler. Get straight to the answer.
6. TONE: Sharp, confident, helpful, and innovative."""

def get_groq_client():
    """Initializes and returns Groq client using active API key."""
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        from groq import Groq
        return Groq(api_key=api_key)
    except Exception as e:
        print(f"Error initializing Groq client: {e}")
        return None

def fetch_active_models(client):
    """Dynamically queries Groq API for available chat models on this key."""
    default_fallback = [
        {"id": "qwen/qwen3.8-27b", "name": "Qwen 3.8 27B (Smart Solver & Creative)", "speed": "Ultra Fast", "type": "chat"},
        {"id": "groq/compound", "name": "Groq Compound AI (Multi-Tool)", "speed": "Super Fast", "type": "chat"},
        {"id": "groq/compound-mini", "name": "Groq Compound Mini (Hyper Speed)", "speed": "Ultra Fast", "type": "chat"}
    ]
    if not client:
        return default_fallback

    try:
        models_data = client.models.list()
        all_ids = [m.id for m in models_data.data]
        valid_chat_models = []

        for mid in all_ids:
            if any(skip in mid for skip in ['whisper', 'guard', 'safeguard', 'orpheus']):
                continue

            name = mid
            if 'qwen' in mid:
                name = "Qwen 3.8 27B (Smart Solver & Creative)"
            elif 'compound-mini' in mid:
                name = "Groq Compound Mini (Hyper Speed)"
            elif 'compound' in mid:
                name = "Groq Compound AI (Multi-Tool)"
            elif 'gpt-oss-120b' in mid:
                name = "GPT-OSS 120B (Deep Reasoning)"
            elif 'gpt-oss-20b' in mid:
                name = "GPT-OSS 20B (Fast)"
            elif 'llama-3.3' in mid:
                name = "Llama 3.3 70B (Pro Problem Solver)"
            elif 'llama-3.1' in mid:
                name = "Llama 3.1 8B (Instant)"

            valid_chat_models.append({
                "id": mid,
                "name": name,
                "speed": "Ultra Fast",
                "type": "chat"
            })

        valid_chat_models.sort(key=lambda x: 0 if 'qwen' in x['id'] else (1 if 'compound' in x['id'] else 2))
        return valid_chat_models if valid_chat_models else default_fallback
    except Exception as e:
        print(f"Error listing models: {e}")
        return default_fallback

def extract_image_intent(prompt):
    """Detects if the user prompt is requesting an image to be generated."""
    if not prompt:
        return None
    for pattern in IMAGE_INTENT_PATTERNS:
        match = re.match(pattern, prompt, re.IGNORECASE)
        if match:
            subject = match.group(1).strip()
            subject = re.sub(r'^(?:of|about|depicting|showing|with)\s+', '', subject, flags=re.IGNORECASE).strip()
            if subject:
                return subject
    return None

def classify_object_for_3d(prompt, force_generate=False):
    """Determines whether a prompt represents a physical object suitable for 3D reconstruction,
    or dynamically synthesizes a 3D blueprint for ANY user-entered object if force_generate is True."""
    if not prompt:
        return {"is_3d_suitable": False}

    prompt_lower = prompt.lower().strip()

    # Check for direct keyword matches across all categories
    for cat_id, cat_info in OBJECT_3D_CATEGORIES.items():
        for kw in cat_info["keywords"]:
            if re.search(r'\b' + re.escape(kw) + r'\b', prompt_lower):
                clean_name = prompt.strip().title()
                if len(clean_name) > 42:
                    clean_name = f"{kw.capitalize()} Concept"

                return {
                    "is_3d_suitable": True,
                    "category": cat_id,
                    "object_name": clean_name,
                    "matched_keyword": kw,
                    "category_title": cat_info["name"],
                    "components": cat_info["components"],
                    "materials": cat_info["materials"],
                    "dimensions": cat_info["dimensions"],
                    "functions": cat_info["functions"]
                }

    # If force_generate is True or user explicitly requests custom 3D projection, synthesize dynamic object
    if force_generate or len(prompt_lower) > 1:
        # Generate clean title
        clean_name = prompt.strip().title()
        if len(clean_name) > 36:
            words = clean_name.split()[:4]
            clean_name = " ".join(words)

        # Dynamic archetype heuristic detection for 3D model base
        detected_category = "dynamic_ai"
        if any(w in prompt_lower for w in ["propeller", "rotor", "quad", "flyer", "hover", "copter", "uav"]):
            detected_category = "drone"
        elif any(w in prompt_lower for w in ["sword", "blade", "katana", "saber", "rifle", "laser", "gun", "cannon", "shield", "spear", "dagger"]):
            detected_category = "weapon"
        elif any(w in prompt_lower for w in ["ship", "vessel", "rocket", "star", "cruiser", "craft", "space", "shuttle", "jet"]):
            detected_category = "spaceship"
        elif any(w in prompt_lower for w in ["watch", "wrist", "band", "time", "clock", "bracelet"]):
            detected_category = "watch"
        elif any(w in prompt_lower for w in ["helmet", "mask", "visor", "goggles", "headset", "vr"]):
            detected_category = "helmet"
        elif any(w in prompt_lower for w in ["heart", "cardio", "lung", "organ", "bionic", "skull", "brain"]):
            detected_category = "heart"
        elif any(w in prompt_lower for w in ["satellite", "dish", "probe", "solar", "orbital", "station"]):
            detected_category = "satellite"
        elif any(w in prompt_lower for w in ["laptop", "deck", "keyboard", "screen", "notebook", "pc"]):
            detected_category = "laptop"
        elif any(w in prompt_lower for w in ["car", "wheel", "motor", "truck", "bike", "chassis", "speed"]):
            detected_category = "vehicle"
        elif any(w in prompt_lower for w in ["bot", "mech", "android", "cyborg", "golem", "arm"]):
            detected_category = "robot"

        # If it matches one of the known archetypes, use its component template adapted to this object
        if detected_category in OBJECT_3D_CATEGORIES:
            base_info = OBJECT_3D_CATEGORIES[detected_category]
            return {
                "is_3d_suitable": True,
                "category": detected_category,
                "object_name": clean_name,
                "matched_keyword": "custom_synthesis",
                "category_title": f"Custom {base_info['name']}",
                "components": base_info["components"],
                "materials": base_info["materials"],
                "dimensions": base_info["dimensions"],
                "functions": f"Custom synthesized 3D projection for {clean_name}. {base_info['functions']}"
            }
        else:
            # Full dynamic procedural category for any arbitrary concept
            return {
                "is_3d_suitable": True,
                "category": "dynamic_ai",
                "object_name": clean_name,
                "matched_keyword": "universal_object",
                "category_title": "Universal Holographic Synthesis",
                "components": [
                    f"{clean_name} Primary Core",
                    "Axial Framework Ring",
                    "Quantum Harmonic Emitter",
                    "Composite Exterior Shell",
                    "Vector Sensor Array",
                    "Auxiliary Flux Stabilizer"
                ],
                "materials": "Polarized Graphene Metamaterial, Superconducting Titanium, Aerogel Glass",
                "dimensions": "Volumetric Scale: 1.6m x 1.2m x 0.9m (AI ESTIMATE)",
                "functions": f"Autonomous dynamic field resonance and volumetric multi-part simulation for {clean_name}."
            }

    return {"is_3d_suitable": False}

def detect_3d_hologram_command(text):
    """Detects if the user is issuing a natural command to control the 3D hologram."""
    if not text:
        return None
    t = text.lower().strip()

    commands = {
        "explode": [r'\bexplode\b', r'\bexploded\b', r'\bseparation\b', r'\bdisassemble\b', r'\bshow components\b', r'\bshow parts\b'],
        "assemble": [r'\bassemble\b', r'\bput together\b', r'\breturn to original\b', r'\bcollapse\b', r'\bunify\b', r'\breassemble\b'],
        "wireframe": [r'\bwireframe\b', r'\bwire frame\b', r'\bmesh view\b'],
        "xray": [r'\bx-?ray\b', r'\btransparent\b', r'\btransparency\b', r'\binternal structure\b'],
        "blueprint": [r'\bblueprint\b', r'\btechnical drawing\b', r'\bcad view\b'],
        "thermal": [r'\bthermal\b', r'\bheat map\b', r'\binfrared\b'],
        "night_vision": [r'\bnight vision\b', r'\bgreen radar\b', r'\bphosphor\b'],
        "glass": [r'\bglass\b', r'\bfrosted\b', r'\brefraction\b'],
        "chrome": [r'\bchrome\b', r'\bmetallic\b', r'\bmirror\b'],
        "neon": [r'\bneon\b', r'\bglowing colors\b', r'\bcyberpunk colors\b'],
        "particle": [r'\bparticles?\b', r'\bpoint cloud\b', r'\bparticle mode\b'],
        "rotate": [r'\brotate\b', r'\bspin\b', r'\bturn around\b', r'\borbit\b'],
        "reset": [r'\breset\b', r'\bcenter model\b', r'\bdefault view\b'],
        "inspect": [r'\binspect\b', r'\bai inspector\b', r'\banalyze model\b', r'\bmodel specs\b'],
        "save": [r'\bsave (?:this )?hologram\b', r'\bsave to vault\b', r'\bstore model\b']
    }

    for action, patterns in commands.items():
        if any(re.search(p, t) for p in patterns):
            return action
    return None

@app.route("/")
def index():
    """Renders main KORTEX chat interface."""
    client = get_groq_client()
    has_key = client is not None
    models = fetch_active_models(client)
    default_model = models[0]["id"] if models else DEFAULT_CHAT_MODEL

    return render_template(
        "index.html",
        has_key=has_key,
        models=models,
        default_model=default_model
    )

@app.route("/api/status", methods=["GET"])
def api_status():
    """Returns API configuration and dynamically detected models."""
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    client = get_groq_client()
    has_key = bool(api_key and client)
    masked_key = ""
    if has_key:
        if len(api_key) > 8:
            masked_key = api_key[:4] + "..." + api_key[-4:]
        else:
            masked_key = "********"

    models = fetch_active_models(client)
    default_model = models[0]["id"] if models else DEFAULT_CHAT_MODEL

    return jsonify({
        "status": "online",
        "has_key": has_key,
        "masked_key": masked_key,
        "default_model": default_model,
        "models": models
    })

@app.route("/api/analyze-object", methods=["POST"])
def analyze_object_endpoint():
    """Analyzes an object prompt or image description for 3D holographic projection suitability."""
    try:
        data = request.get_json() or {}
        prompt = data.get("prompt", "").strip()
        force_any = data.get("force_any", True)
        analysis = classify_object_for_3d(prompt, force_generate=force_any)
        return jsonify({"success": True, "analysis": analysis})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/save-key", methods=["POST"])
def save_api_key():
    """Saves Groq API key directly to .env and updates environment."""
    try:
        data = request.get_json() or {}
        new_key = data.get("api_key", "").strip()

        if not new_key:
            return jsonify({"success": False, "error": "API key cannot be empty"}), 400

        os.environ["GROQ_API_KEY"] = new_key

        env_path = os.path.join(os.path.dirname(__file__), ".env")
        env_lines = []
        key_found = False

        if os.path.exists(env_path):
            with open(env_path, "r", encoding="utf-8") as f:
                env_lines = f.readlines()

        new_lines = []
        for line in env_lines:
            if line.strip().startswith("GROQ_API_KEY="):
                new_lines.append(f"GROQ_API_KEY={new_key}\n")
                key_found = True
            else:
                new_lines.append(line)

        if not key_found:
            new_lines.insert(0, f"GROQ_API_KEY={new_key}\n")

        with open(env_path, "w", encoding="utf-8") as f:
            f.writelines(new_lines)

        return jsonify({"success": True, "message": "Groq API key saved successfully!"})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/chat/stream", methods=["POST"])
def chat_stream():
    """Streaming chat completion with automatic image creation, 3D metadata, and model fallback."""
    client = get_groq_client()
    if not client:
        def error_gen():
            error_data = {
                "error": "Groq API Key is missing. Please open Settings (⚙️) to save your key or set GROQ_API_KEY in .env."
            }
            yield f"data: {json.dumps(error_data)}\n\n"
            yield "data: [DONE]\n\n"
        return Response(error_gen(), mimetype="text/event-stream")

    try:
        data = request.get_json() or {}
        user_messages = data.get("messages", [])
        requested_model = data.get("model", "").strip()
        temperature = float(data.get("temperature", 0.7))
        image_data = data.get("image", None)

        # Get latest user message
        latest_user_text = ""
        for m in reversed(user_messages):
            if m.get("role") == "user":
                latest_user_text = m.get("content", "").strip()
                break

        # 1. 3D HOLOGRAM COMMAND INTERCEPTION:
        holo_cmd = detect_3d_hologram_command(latest_user_text)
        if holo_cmd:
            cmd_labels = {
                "explode": "EXPLODED VIEW activated. Decomposing component hierarchy...",
                "assemble": "ASSEMBLING MODEL. Unifying components into baseline geometry...",
                "wireframe": "WIREFRAME LAB MODE engaged. Rendering topological edge matrix...",
                "xray": "X-RAY SCAN MODE enabled. Depth translucency adjusted...",
                "blueprint": "BLUEPRINT TECHNICAL MODE active. Rendering architectural drafting lines...",
                "thermal": "THERMAL SPECTRUM analysis engaged...",
                "night_vision": "NIGHT VISION phosphor radar enabled...",
                "glass": "FROSTED GLASS refractive material applied...",
                "chrome": "MIRROR CHROME metallic reflectivity active...",
                "neon": "ELECTRIC NEON gradient surge active...",
                "particle": "POINT CLOUD vertex particle matrix generated...",
                "rotate": "AUTO-ORBIT rotation toggled...",
                "reset": "CAMERA & POSITION reset to origin...",
                "inspect": "AI OBJECT INSPECTOR telemetry opened...",
                "save": "HOLOGRAM SAVED to Hologram Vault..."
            }
            msg = cmd_labels.get(holo_cmd, f"Executing 3D command: {holo_cmd}...")
            payload = {
                "content": f"✨ **Holographic Command Acknowledged**\n\n`{msg}`\n<!-- KORTEX_HOLO_CMD: {holo_cmd} -->"
            }
            def cmd_stream():
                yield f"data: {json.dumps(payload)}\n\n"
                yield "data: [DONE]\n\n"
            return Response(stream_with_context(cmd_stream()), mimetype="text/event-stream")

        # 2. AUTO IMAGE GENERATION & 3D OBJECT RECOGNITION:
        image_prompt = extract_image_intent(latest_user_text)
        if image_prompt:
            seed = int(time.time() * 1000) % 1000000
            encoded = urllib.parse.quote(image_prompt)
            image_url = f"https://image.pollinations.ai/prompt/{encoded}?width=1024&height=1024&nologo=true&enhance=true&seed={seed}"

            # Classify for 3D suitability
            analysis_3d = classify_object_for_3d(image_prompt)

            meta_data = {
                "prompt": image_prompt,
                "image_url": image_url,
                "seed": seed,
                "is_3d_suitable": analysis_3d.get("is_3d_suitable", False),
                "category": analysis_3d.get("category", "generic"),
                "object_name": analysis_3d.get("object_name", image_prompt.capitalize()),
                "components": analysis_3d.get("components", ["Main Structure", "Sub-Assembly"]),
                "materials": analysis_3d.get("materials", "Carbon Matrix Composite"),
                "dimensions": analysis_3d.get("dimensions", "Estimated Scale: 1.0m (AI ESTIMATE)"),
                "functions": analysis_3d.get("functions", "Multi-purpose autonomous capability")
            }

            meta_json = json.dumps(meta_data)

            if analysis_3d.get("is_3d_suitable", False):
                status_note = f"💠 **3D HOLOGRAM READY**: *\"{analysis_3d.get('object_name')}\"* identified as a **{analysis_3d.get('category_title')}**.\n\nClick **PROJECT IN 3D** below to construct and interact with the holographic model!"
            else:
                status_note = "✨ *High-resolution AI visual rendered for you.*"

            reply_text = (
                f"🎨 **Generated Image for:** *\"{image_prompt}\"*\n\n"
                f"![{image_prompt}]({image_url})\n\n"
                f"{status_note}\n"
                f"<!-- KORTEX_IMAGE_META: {meta_json} -->"
            )

            def img_stream():
                words = reply_text.split(" ")
                for i in range(0, len(words), 4):
                    chunk = " ".join(words[i:i+4]) + (" " if i+4 < len(words) else "")
                    yield f"data: {json.dumps({'content': chunk})}\n\n"
                    time.sleep(0.015)
                yield "data: [DONE]\n\n"

            return Response(stream_with_context(img_stream()), mimetype="text/event-stream")

        # 3. GENERAL PROBLEM SOLVER & CONVERSATION:
        active_models = fetch_active_models(client)
        available_ids = [m["id"] for m in active_models]

        if requested_model and requested_model in available_ids:
            primary_model = requested_model
        else:
            primary_model = available_ids[0] if available_ids else DEFAULT_CHAT_MODEL

        formatted_messages = [{"role": "system", "content": SYSTEM_PROMPT}]
        for idx, msg in enumerate(user_messages):
            role = msg.get("role", "user")
            content = msg.get("content", "")
            if role == "user" and idx == len(user_messages) - 1 and image_data:
                formatted_messages.append({
                    "role": "user",
                    "content": [
                        {"type": "text", "text": content or "Analyze this image and provide insights and feasible solutions."},
                        {"type": "image_url", "image_url": {"url": image_data}}
                    ]
                })
            else:
                formatted_messages.append({"role": role, "content": content})

        def event_stream():
            model_to_try = primary_model
            stream = None

            try:
                stream = client.chat.completions.create(
                    model=model_to_try,
                    messages=formatted_messages,
                    temperature=temperature,
                    stream=True
                )
            except Exception as e:
                err_str = str(e)
                print(f"Primary model {model_to_try} failed: {err_str}. Attempting fallback...")
                fallback_candidates = [m for m in available_ids if m != model_to_try]
                fallback_success = False
                for fb in fallback_candidates:
                    try:
                        print(f"Trying fallback model: {fb}")
                        stream = client.chat.completions.create(
                            model=fb,
                            messages=formatted_messages,
                            temperature=temperature,
                            stream=True
                        )
                        fallback_success = True
                        break
                    except Exception as fb_err:
                        print(f"Fallback {fb} failed: {fb_err}")

                if not fallback_success or not stream:
                    yield f"data: {json.dumps({'error': f'Model error: {err_str}'})}\n\n"
                    yield "data: [DONE]\n\n"
                    return

            try:
                for chunk in stream:
                    delta = chunk.choices[0].delta
                    if delta and delta.content:
                        yield f"data: {json.dumps({'content': delta.content})}\n\n"
                yield "data: [DONE]\n\n"
            except Exception as stream_err:
                print(f"Streaming error mid-stream: {stream_err}")
                yield f"data: {json.dumps({'error': str(stream_err)})}\n\n"
                yield "data: [DONE]\n\n"

        return Response(stream_with_context(event_stream()), mimetype="text/event-stream")

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/transcribe", methods=["POST"])
def transcribe_audio():
    """Transcribes audio using Groq Whisper API."""
    client = get_groq_client()
    if not client:
        return jsonify({"error": "Groq API Key is not configured."}), 400

    if 'audio' not in request.files:
        return jsonify({"error": "No audio file provided"}), 400

    audio_file = request.files['audio']
    if audio_file.filename == '':
        return jsonify({"error": "Empty audio file"}), 400

    try:
        filename = audio_file.filename or "recording.webm"
        file_bytes = audio_file.read()

        transcription = client.audio.transcriptions.create(
            file=(filename, file_bytes),
            model=AUDIO_MODEL,
            response_format="json",
            temperature=0.0
        )
        return jsonify({"success": True, "text": transcription.text})
    except Exception as e:
        print(f"Transcription error: {e}")
        return jsonify({"error": str(e)}), 500

@app.route("/api/generate-image", methods=["POST"])
def generate_image():
    """Generates AI images dynamically with support for variations, custom seeds, and styles."""
    try:
        data = request.get_json() or {}
        prompt = data.get("prompt", "").strip()
        variation = data.get("variation", False)
        custom_seed = data.get("seed", None)

        if not prompt:
            return jsonify({"error": "Prompt is required"}), 400

        if custom_seed:
            seed = int(custom_seed)
        elif variation:
            # Generate varied seed with slight aesthetic modifier
            seed = (int(time.time() * 1000) + 4242) % 1000000
            prompt = f"{prompt}, alternate angle, intricate detail, cinematic atmosphere"
        else:
            seed = int(time.time() * 1000) % 1000000

        encoded_prompt = urllib.parse.quote(prompt)
        image_url = f"https://image.pollinations.ai/prompt/{encoded_prompt}?width=1024&height=1024&nologo=true&enhance=true&seed={seed}"

        # Analyze object suitability
        analysis_3d = classify_object_for_3d(prompt)

        return jsonify({
            "success": True,
            "prompt": prompt,
            "image_url": image_url,
            "seed": seed,
            "analysis_3d": analysis_3d
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    port = int(os.getenv("FLASK_PORT", 5000))
    debug = os.getenv("FLASK_DEBUG", "1") == "1"
    print(f" Starting KORTEX.AI on http://127.0.0.1:{port}")
    app.run(host="0.0.0.0", port=port, debug=debug)
