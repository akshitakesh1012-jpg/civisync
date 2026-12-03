/* ==========================================================================
   1. CRASH-PROOF API INITIALIZATIONS
   ========================================================================== */
let supabaseClient = null;

try {
  const { createClient } = supabase;
  const supabaseUrl = 'https://nsyoivdrcydlfcvipzfy.supabase.co'; 
  const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5zeW9pdmRyY3lkbGZjdmlwemZ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE2ODk0MTQsImV4cCI6MjA4NzI2NTQxNH0.cjoVyfucX3nu0BjBreN2FapxL9h0_dISr6KSat4TNZY"; 
  supabaseClient = createClient(supabaseUrl, supabaseKey);
} catch (error)  {
  console.error("Supabase Init Error:", error); 
}

try { 
  emailjs.init("4lz8tkSPkcYPZw44G"); 
} catch (error) { 
  console.error("EmailJS Init Error:", error); 
}
/* ==========================================================================
   🤖 THREE.JS CIVIBOT AVATAR
   ========================================================================== */
let botScene, botCamera, botRenderer, botCore, botRing;
let isBotInitialized = false;

function initCiviBot3D() {
  const container = document.getElementById('civibot-3d-container');
  if (!container || typeof THREE === 'undefined' || isBotInitialized) return;

  botScene = new THREE.Scene();
  botCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  botCamera.position.z = 5;

  botRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  botRenderer.setSize(80, 80); // Matches the CSS width/height
  container.appendChild(botRenderer.domElement);

  // Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  botScene.add(ambientLight);
  const pointLight = new THREE.PointLight(0x3b82f6, 2);
  pointLight.position.set(2, 3, 4);
  botScene.add(pointLight);

  // The Holographic Core (Sphere)
  const coreGeo = new THREE.IcosahedronGeometry(1, 1);
  const coreMat = new THREE.MeshStandardMaterial({ 
      color: 0x3b82f6, 
      wireframe: true, 
      emissive: 0x2563eb, 
      emissiveIntensity: 0.8 
  });
  botCore = new THREE.Mesh(coreGeo, coreMat);
  botScene.add(botCore);

  // The Outer Orbital Ring
  const ringGeo = new THREE.TorusGeometry(1.6, 0.05, 16, 100);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.6 });
  botRing = new THREE.Mesh(ringGeo, ringMat);
  botRing.rotation.x = Math.PI / 2;
  botScene.add(botRing);

  // Animate the Bot
  function animateBot() {
    requestAnimationFrame(animateBot);
    botCore.rotation.y += 0.01;
    botCore.rotation.x += 0.005;
    
    botRing.rotation.x += 0.02;
    botRing.rotation.y += 0.01;
    
    // Add a subtle breathing scale effect
    const time = Date.now() * 0.003;
    botCore.scale.setScalar(1 + Math.sin(time) * 0.05);

    botRenderer.render(botScene, botCamera);
  }
  animateBot();
  isBotInitialized = true;
}

// Initialize the 3D bot after a short delay so it doesn't block page load
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(initCiviBot3D, 1500);
});
/* ==========================================================================
   2. GLOBAL STATE VARIABLES
   ========================================================================== */
let currentUser = JSON.parse(sessionStorage.getItem('civisync_user')) || null; 
let trackTabActive = 'All'; 
let mapInstance = null; 
let dedicatedMapInstance = null; 
let heatmapInstance = null; 
let activeModalIssueId = null; 
let charts = {}; 
let truckTweens = [];
let currentFileBase64 = 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80';
let typeInterval; 
let pendingLoginEmail = ""; 
let realGeneratedOTP = "";
let resetEmailMemory = "";
let resetOTPMemory = "";
let deferredPrompt; 
const MAX_PRESSURE_UPVOTES = 50;

/* ==========================================================================
   OFFLINE-FIRST INDEXEDDB ENGINE & SERVICE WORKER
   ========================================================================== */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js');
  });
}

let offlineDB;
const dbRequest = indexedDB.open("CiviSyncOffline", 1);

dbRequest.onupgradeneeded = (event) => {
  offlineDB = event.target.result;
  offlineDB.createObjectStore("pending_reports", { keyPath: "id" });
};

dbRequest.onsuccess = (event) => {
  offlineDB = event.target.result;
  syncOfflineReports();
};

window.addEventListener('online', syncOfflineReports);

async function syncOfflineReports() {
  if (!navigator.onLine || !supabaseClient || !offlineDB) return;

  const transaction = offlineDB.transaction("pending_reports", "readonly");
  const store = transaction.objectStore("pending_reports");
  const request = store.getAll();

  request.onsuccess = async () => {
    const offlineReports = request.result;
    if (offlineReports.length > 0) {
      showToast(`Syncing ${offlineReports.length} offline reports...`, 'primary', '🔄');
      
      for (let report of offlineReports) {
        const { error } = await supabaseClient.from('issues').insert([report]);
        if (!error) {
          const deleteTx = offlineDB.transaction("pending_reports", "readwrite");
          deleteTx.objectStore("pending_reports").delete(report.id);
        }
      }
      showToast(`All offline reports synced successfully!`, 'success', '✅');
      if (document.getElementById('view-track').classList.contains('active')) renderTrack();
    }
  };
}

/* ==========================================================================
   3. PWA INSTALL BANNER LOGIC (FIXED)
   ========================================================================== */
// let deferredPrompt;

window.addEventListener('beforeinstallprompt', (e) => {
  // Prevent Chrome 67 and earlier from automatically showing the prompt
  e.preventDefault();
  // Stash the event so it can be triggered later.
  deferredPrompt = e;
  
  // 🔥 FIX 1: Target the exact ID used in your index.html
  const promptEl = document.getElementById('pwa-install-banner');
  if(promptEl) promptEl.classList.remove('hidden');
});

// 🔥 FIX 2: Rename function to match your HTML onclick="dismissPWA()"
function dismissPWA() {
  const promptEl = document.getElementById('pwa-install-banner');
  if(promptEl) promptEl.classList.add('hidden');
}

async function installPWA() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`PWA Install: ${outcome}`);
    deferredPrompt = null;
  }
  dismissPWA();
}
/* ==========================================================================
   4. GLOBAL LOADER ENGINE (BULLETPROOFED)
   ========================================================================== */
function showLoader() { 
  const loader = document.getElementById('global-loader');
  if(loader) { loader.style.opacity = '1'; loader.style.pointerEvents = 'all'; }
}

function hideLoader() { 
  const loader = document.getElementById('global-loader');
  if(loader) { 
    loader.style.opacity = '0'; 
    loader.style.pointerEvents = 'none'; 
  }
}

window.addEventListener('load', hideLoader);
setTimeout(hideLoader, 3500);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    hideLoader();
  }
});

/* ==========================================================================
   5. SCROLL ANIMATIONS & INTERACTIVITY
   ========================================================================== */
function initScrollAnimations() {
  if (typeof IntersectionObserver === 'undefined') return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add('is-visible'); });
  }, { threshold: 0.1, rootMargin: "0px 0px -50px 0px" });

  document.querySelectorAll('.scroll-anim').forEach(el => observer.observe(el));
}

function toggleFAQ(element) {
  const parentItem = element.parentElement;
  if (!parentItem) return;
  document.querySelectorAll('.faq-item').forEach(item => { if(item !== parentItem) item.classList.remove('active'); });
  parentItem.classList.toggle('active');
}

/* ==========================================================================
   6. OAUTH SESSION CATCHER (PRODUCTION READY)
   ========================================================================== */
if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_IN' && session) {
      if (currentUser && currentUser.email === session.user.email) return; 

      showLoader();
      const email = session.user.email;
      const name = session.user.user_metadata?.full_name || email.split('@')[0];

      try {
          const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve({ error: { message: "TIMEOUT_FREEZE" } }), 30000));
          let { data, error } = await Promise.race([
              supabaseClient.from('app_users').select('*').eq('email', email),
              timeoutPromise
          ]);
    
          if (error && error.message === "TIMEOUT_FREEZE") {
              console.warn("DB Cold Start - Using graceful fallback mode");
              currentUser = { name: name, email: email, role: 'citizen', points: 150 };
          } else if (!data || data.length === 0) {
            let { data: newUser } = await supabaseClient.from('app_users').insert([{ name: name, email: email, password: 'oauth_user_secure', role: 'citizen', points: 150 }]).select();
            currentUser = newUser ? newUser[0] : { name: name, email: email, role: 'citizen', points: 150 };
          } else {
            currentUser = data[0];
          }
      } catch(err) {
          console.error("OAuth DB Fetch Error:", err);
          currentUser = { name: name, email: email, role: 'citizen', points: 150 };
      } finally {
          sessionStorage.setItem('civisync_user', JSON.stringify(currentUser));
          window.history.replaceState(null, null, window.location.pathname); 
          
          applyLoginUI();
          navigate(currentUser.role === 'citizen' ? 'track' : 'admin');
          showToast(`Welcome via Social Login, ${currentUser.name}!`, 'success', '✅');
          hideLoader();
      }
    }
  });
}

/* ==========================================================================
   7. LOCAL RULE-BASED ACTION CHATBOT 
   ========================================================================== */
/* ==========================================================================
   🧠 CIVIBOT PERSISTENT MEMORY ENGINE
   ========================================================================== */
let hasBotGreeted = false;

async function generateContextualGreeting() {
    const body = document.getElementById('chat-body');
    const badge = document.getElementById('bot-badge');
    
    // Clear notification badge
    if(badge) badge.classList.add('hidden');

    // If the bot already greeted them in this session, don't repeat it
    if (hasBotGreeted) return;
    
    // Show typing indicator
    const typingId = 'typing-intro';
    body.innerHTML = `<div id="${typingId}" class="chat-msg msg-bot"><div class="bot-typing"><span></span><span></span><span></span></div></div>`;
    
    let greeting = "";
    
    // 1. Check if the user is logged in
    if (currentUser && currentUser.role === 'citizen') {
        // Fetch their specific data from the local DB simulation
        let db = await getDB();
        let myIssues = db.filter(i => i.reporter_email === currentUser.email && i.status !== 'resolved');
        
        let issueContext = myIssues.length > 0 
            ? `I see you currently have <strong>${myIssues.length} open ticket(s)</strong> in your ward.` 
            : `You currently have no open tickets.`;

        greeting = `Welcome back, <strong>${currentUser.name.split(' ')[0]}</strong>! ⚡<br><br>
                    You currently have <strong>${currentUser.points} Civic Points</strong>. ${issueContext}<br><br>
                    Would you like to report a new issue, or check the status of your existing ones?`;
    } else if (currentUser && (currentUser.role === 'admin' || currentUser.role === 'gov')) {
        let db = await getDB();
        let pending = db.filter(i => i.status === 'pending').length;
        
        greeting = `Authority Access Recognized. Welcome, <strong>${currentUser.name}</strong>. 🛡️<br><br>
                    There are currently <strong>${pending} pending issues</strong> awaiting your review across the grid. Need me to pull up the analytics or the budget dashboard?`;
    } else {
        // Guest fallback
        greeting = `Hello, Citizen! I am CiviBot, your local AI assistant.<br><br>
                    I can help you report infrastructure damage, track government response times, or find local NGO volunteer opportunities.<br><br>
                    <strong>Log in</strong> to allow me to track your personal civic data!`;
    }

    // Replace typing indicator with the contextual greeting
    setTimeout(() => {
        const typeEl = document.getElementById(typingId);
        if(typeEl) typeEl.remove();
        
        body.innerHTML += `<div class="chat-msg msg-bot">${greeting}
            <div class="chat-quick-replies" style="margin-top:10px; display:flex; gap:5px; flex-wrap:wrap;">
              ${currentUser ? `<button class="chat-chip" onclick="quickReply('Show my tickets')">My Tickets</button>` : `<button class="chat-chip" onclick="quickReply('How do I log in?')">Login</button>`}
              <button class="chat-chip" onclick="quickReply('Report an issue')">Report Issue</button>
              <button class="chat-chip" onclick="quickReply('View leaderboard')">Leaderboard</button>
            </div>
        </div>`;
        body.scrollTop = body.scrollHeight;
        hasBotGreeted = true;
    }, 1200);
}

function toggleChat() { 
  const cw = document.getElementById('chat-window');
  const botIcon = document.getElementById('civibot-3d-container');
  
  if(cw) {
    const isHidden = cw.classList.contains('hidden');
    cw.classList.toggle('hidden');
    
    if(isHidden) {
        // Opening chat
        if(typeof gsap !== 'undefined') {
            gsap.fromTo(cw, {opacity:0, scale:0.8, y:20}, {opacity:1, scale:1, y:0, duration:0.4, ease: "back.out(1.2)"});
            gsap.to(botIcon, { scale: 0.9, duration: 0.2 });
        }
        generateContextualGreeting();
    } else {
        // Closing chat
        if(typeof gsap !== 'undefined') gsap.to(botIcon, { scale: 1, duration: 0.2 });
    }
  }
}
// Function to handle clicking the Quick Reply chips
function quickReply(txt) { 
  const input = document.getElementById('chat-msg'); 
  if(input) { 
    input.value = txt; 
    sendLocalChat(); 
  } 
}
/* ==========================================================================
   🤖 UPGRADED CIVIBOT: SMART INTENT ROUTING ENGINE
   ========================================================================== */
async function sendLocalChat() {
  const input = document.getElementById('chat-msg'); 
  if(!input) return;
  const rawTxt = input.value.trim().toLowerCase(); 
  if(!rawTxt) return;
  
  const body = document.getElementById('chat-body'); 
  // 1. Post User Message
  body.innerHTML += `<div class="chat-msg msg-user">${input.value}</div>`; 
  input.value = ''; 
  body.scrollTop = body.scrollHeight;
  
  // 2. Show Bot Typing Indicator
  const typingId = 'typing-' + Date.now();
  body.innerHTML += `<div id="${typingId}" class="chat-msg msg-bot"><div class="bot-typing"><span></span><span></span><span></span></div></div>`;
  body.scrollTop = body.scrollHeight;

  // 3. Simulate AI Processing Delay
  setTimeout(async () => {
    const typeEl = document.getElementById(typingId);
    if(typeEl) typeEl.remove();
    
    let reply = "I'm the local CiviBot! Try asking me to 'report an issue', 'open the map', or 'view my profile'.";
    let targetRoute = null;
    let requiresAuth = false;

    // --- A. GREETING INTENT ---
    if (rawTxt === 'hi' || rawTxt === 'hello' || rawTxt === 'hey') {
      reply = `Hello! 👋 I'm CiviBot. I can help you navigate CiviSync. Where would you like to go today? (e.g., Dashboard, Map, Profile, Report)`;
    } 
    // --- B. COMPLEX CONTEXT INTENTS ---
    else if (rawTxt.includes('my tickets') || rawTxt.includes('my issue')) {
        if(currentUser && currentUser.role === 'citizen') {
            let db = await getDB();
            let myIssues = db.filter(i => i.reporter_email === currentUser.email);
            if(myIssues.length > 0) {
                reply = `You have ${myIssues.length} total tickets on record. Routing you to your timeline now!`;
                setTimeout(() => { navigate('profile'); switchProfileTab('timeline', document.querySelector('.tab-pill')); }, 1500);
            } else {
                reply = `I checked the grid, ${currentUser.name.split(' ')[0]}, but you don't have any tickets yet. Ready to report your first one?`;
            }
        } else {
            reply = "You need to log in as a citizen so I can pull up your specific encrypted data!";
        }
    }
    // --- C. UNIVERSAL PAGE ROUTING ENGINE ---
    else {
      // Map keywords to CiviSync view IDs and Auth requirements
      const routeDictionary = {
        'architect': { id: 'team', msg: 'Routing you to the Team Hack Overflow page!', auth: false },
        'team': { id: 'team', msg: 'Routing you to the Team Hack Overflow page!', auth: false },
        'home': { id: 'landing', msg: 'Taking you to the Home page!', auth: false },
        'about': { id: 'about', msg: 'Opening the About Us page.', auth: false },
        'guideline': { id: 'guidelines', msg: 'Fetching the City Guidelines.', auth: false },
        'transparency': { id: 'transparency', msg: 'Loading the Public Transparency Meter.', auth: false },
        'report': { id: 'report', msg: 'Initializing the Issue Uplink portal!', auth: true },
        'track': { id: 'track', msg: 'Fetching the Tracking Dashboard for you!', auth: true },
        'map': { id: 'map', msg: 'Loading the Interactive Issue Map.', auth: true },
        // 'leaderboard': { id: 'leaderboard', msg: 'Let\\'s see who\\'s carrying the city. Routing to Leaderboard!', auth: true },
        'leaderboard': { id: 'leaderboard', msg: 'Let\'s see who\'s carrying the city. Routing to Leaderboard!', auth: true },
        'point': { id: 'points', msg: 'Opening your Civic Points & Rewards page!', auth: true },
        'reward': { id: 'points', msg: 'Opening your Civic Points & Rewards page!', auth: true },
        'ngo': { id: 'ngo', msg: 'Routing you to the Community NGO Hub!', auth: true },
        'volunteer': { id: 'ngo', msg: 'Routing you to the Community NGO Hub!', auth: true },
        'dashboard': { id: 'admin', msg: 'Accessing the Authority Dashboard.', auth: true },
        'admin': { id: 'admin', msg: 'Accessing the Authority Dashboard.', auth: true },
        'budget': { id: 'budget', msg: 'Opening Municipal Budget Management.', auth: true },
        'analytic': { id: 'analytics', msg: 'Loading the Analytics Dashboard.', auth: true },
        'gov': { id: 'gov', msg: 'Entering the Government Action Portal.', auth: true },
        'integration': { id: 'integrations', msg: 'Opening Platform Integrations.', auth: true },
        'audit': { id: 'superadmin', msg: 'Accessing System Oversight & Audit Logs.', auth: true },
        'superadmin': { id: 'superadmin', msg: 'Accessing System Oversight & Audit Logs.', auth: true },
        'profile': { id: 'profile', msg: 'Redirecting to your Smart Citizen Identity.', auth: true },
        'setting': { id: 'settings', msg: 'Opening Account Settings.', auth: true }
      };

      // Loop through the dictionary to see if the user's text contains any of our keywords
      for (const [keyword, routeData] of Object.entries(routeDictionary)) {
        if (rawTxt.includes(keyword)) {
          reply = `✅ ${routeData.msg}`;
          targetRoute = routeData.id;
          requiresAuth = routeData.auth;
          break; // Stop searching once we find a match
        }
      }
    }

    // 4. Post Bot Reply
    body.innerHTML += `<div class="chat-msg msg-bot">${reply}</div>`; 
    body.scrollTop = body.scrollHeight;

    // 5. Execute the Route (if a match was found)
    if (targetRoute) {
      setTimeout(() => {
        if (requiresAuth) {
          checkAuthAndGo(targetRoute);
        } else {
          navigate(targetRoute);
        }
      }, 1500); // Wait 1.5s so the user can read the bot's reply before the screen changes
    }

  }, 1200);
}
/* ==========================================================================
   8. CORE UI & UTILITIES
   ========================================================================== */
// function showToast(message, type = 'primary', icon = '🔔') {
function showToast(message, type = 'primary', icon = '🔔') {
  // 🔥 THE MAGIC WIRE: Automatically pushes every Toast to the Notification Log!
  if (typeof addSystemAlert === "function") addSystemAlert("Action Logged", message, type);

  // ... [the rest of your existing showToast code remains exactly the same] ...
  const container = document.getElementById('toast-container');
  if(!container) return;
  const toast = document.createElement('div'); 
  toast.className = `toast ${type}`; 
  toast.innerHTML = `<span class="toast-icon">${icon}</span> <span>${message}</span>`;
  container.appendChild(toast);
  
  if(typeof gsap !== 'undefined') {
    gsap.fromTo(toast, { x: 120, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: "back.out(1.7)" });
    setTimeout(() => { gsap.to(toast, { x: 120, opacity: 0, duration: 0.4, ease: "power2.in", onComplete: () => toast.remove() }); }, 4000);
  } else {
    toast.style.opacity = 1; toast.style.transform = "translateX(0)";
    setTimeout(() => toast.remove(), 4000);
  }
}

async function dispatchEmail(userEmail, userName, actionTitle, actionDetails) {
  try {
    await emailjs.send("service_olnd4m8", "template_z074pbn", { 
      to_email: userEmail, name: userName, user_name: userName, action_title: actionTitle, action_details: actionDetails 
    });
  } catch (error) { console.error("Email Dispatch Failed:", error); }
}

function createRipple(event) {
  const button = event.currentTarget; 
  const circle = document.createElement("span");
  const d = Math.max(button.clientWidth, button.clientHeight);
  circle.style.width = circle.style.height = `${d}px`; 
  circle.style.left = `${event.clientX - button.getBoundingClientRect().left - d/2}px`; 
  circle.style.top = `${event.clientY - button.getBoundingClientRect().top - d/2}px`;
  circle.classList.add("ripple"); 
  const existing = button.getElementsByClassName("ripple")[0]; 
  if(existing) existing.remove();
  button.appendChild(circle);
}

function triggerHeroAnimation() { 
  setTimeout(() => document.querySelectorAll('.reveal-text').forEach(el => el.classList.add('visible')), 100); 
}

function triggerTypewriter() {
  const el = document.getElementById('typewriter-text'); if(!el) return; 
  clearInterval(typeInterval); el.innerHTML = '<span id="tw-content"></span><span class="cursor-blink">&nbsp;</span>';
  const contentEl = document.getElementById('tw-content'); 
  const text = "A Smarter Way to Report,^Track, and Resolve Civic Issues."; 
  let idx = 0;
  
  typeInterval = setInterval(() => { 
    if(idx < text.length) { 
      if(text.charAt(idx) === '^') contentEl.innerHTML += "<br>"; 
      else contentEl.innerHTML += text.charAt(idx); 
      idx++; 
    } else { clearInterval(typeInterval); }
  }, 50);
}

function animateCounter(elementId, targetValue) {
  const el = document.getElementById(elementId);
  if (!el || typeof gsap === 'undefined') {
    if (el) el.innerText = targetValue;
    return;
  }
  
  const numericValue = parseFloat(targetValue.toString().replace(/[^0-9.-]+/g, ""));
  if (isNaN(numericValue)) return;

  gsap.fromTo(el, 
    { innerHTML: 0 }, 
    { 
      innerHTML: numericValue, 
      duration: 2, 
      ease: "power3.out", 
      snap: { innerHTML: 1 }, 
      onUpdate: function() {
        el.innerHTML = Math.round(this.targets()[0].innerHTML);
      }
    }
  );
}

function toggleTheme() { document.body.classList.toggle('dark-theme'); }

document.addEventListener('DOMContentLoaded', async () => { 
  document.querySelectorAll('.ripple-element').forEach(btn => btn.addEventListener('click', createRipple)); 
  initScrollAnimations();

  if(document.getElementById('testimonial-track') && typeof gsap !== 'undefined') {
      gsap.to('#testimonial-track', { x: "-50%", duration: 30, ease: "none", repeat: -1 });
  }
  
  if (currentUser) { 
    applyLoginUI(); 
    navigate(currentUser.role === 'citizen' ? 'track' : 'admin'); 
  }
  await runAutoEscalationEngine(); 

  // Initialize existing Three.js backgrounds
  setTimeout(init3DBackground, 1000);
});

/* ==========================================================================
   9. DB ABSTRACTIONS & SETTINGS SYNC (WITH SECURE TIMEOUTS)
   ========================================================================== */
async function getDB() { 
  if(!supabaseClient) return getFallbackData(); 
  
  try {
      console.log("⏳ Waiting for Supabase to respond (No timeout)...");
      
      // Removed Promise.race. It will wait here until Supabase gives a definitive answer.
      let { data, error } = await supabaseClient.from('issues').select('*').order('created', { ascending: false });
      
      if (error) {
          console.error("🔴 SUPABASE ACTUAL ERROR:", error);
          return getFallbackData(); 
      }
      
      if (!data || data.length === 0) {
          console.warn("⚠️ Supabase returned an empty array (No issues found).");
          return getFallbackData();
      }

      console.log("✅ Supabase fetch successful!", data);
      return data; 
      
  } catch (err) { 
      console.error("🔴 CATCH BLOCK ERROR:", err);
      return getFallbackData(); 
  }
}
function getFallbackData() {
  return [
    {
      id: "ISS-DEMO-1", title: "Severe Subterranean Pipe Burst", category: "Water Leak", desc: "Main water line burst causing local flooding.", location: "Lat: 31.25 | Lng: 75.70", priority: "high", status: "pending", created: new Date().toISOString(), daysPending: 4, escalationLevel: 1, upvotes: 42, dept: "Water Department", img: "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80", lat: 31.25, lng: 75.70, budget: "Pending Budget Constraint", tempAction: "Water shut off temporarily.", volunteers: 2, schedule: "Awaiting Assessment", timeline: [{title: 'Complaint Submitted', date: new Date().toISOString(), type:'active'}], comments: []
    },
    {
      id: "ISS-DEMO-2", title: "Highway Pothole Cluster", category: "Pothole", desc: "Multiple deep potholes causing traffic slowdowns.", location: "Lat: 31.26 | Lng: 75.72", priority: "medium", status: "in progress", created: new Date(Date.now() - 86400000).toISOString(), daysPending: 1, escalationLevel: 0, upvotes: 15, dept: "Public Works", img: "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80", lat: 31.26, lng: 75.72, budget: "Funded", tempAction: "", volunteers: 0, schedule: "Crew dispatched", timeline: [{title: 'Crew Dispatched', date: new Date().toISOString(), type:'live'}], comments: []
    }
  ];
}

async function updateDB(id, updates) { 
  if(supabaseClient) await supabaseClient.from('issues').update(updates).eq('id', id); 
}

async function logAudit(action, details) {
  if(!currentUser || !supabaseClient) return;
  await supabaseClient.from('audit_logs').insert([{ user_email: currentUser.email, role: currentUser.role, action: action, details: details }]);
}

async function logPointsHistory(action, points) {
  if(!currentUser || !supabaseClient) return;
  await supabaseClient.from('points_history').insert([{ user_email: currentUser.email, action: action, points_change: points }]);
  renderPointsHistory(); 
}

async function updateUserStats(pointsAdd, reportedAdd, volAdd, actionName) {
  if(!currentUser || !supabaseClient) return;
  currentUser.points += pointsAdd; currentUser.reported += reportedAdd; currentUser.volunteered += volAdd;
  sessionStorage.setItem('civisync_user', JSON.stringify(currentUser));
  
  try {
    await supabaseClient.from('app_users').update({ points: currentUser.points, reported: currentUser.reported, volunteered: currentUser.volunteered }).eq('id', currentUser.id);
  } catch(e) { console.error("Could not sync points to DB"); }
  
  if(pointsAdd > 0) {
    await logPointsHistory(actionName, pointsAdd);
    showToast(`You earned ${pointsAdd} Civic Points!`, 'success', '⭐');
    dispatchEmail(currentUser.email, currentUser.name, `Points Earned: ${actionName}`, `Congratulations! You just earned ${pointsAdd} Civic Points.`);
  } else if (pointsAdd < 0) {
    await logPointsHistory(actionName, pointsAdd);
    showToast(`Redeemed ${Math.abs(pointsAdd)} Civic Points!`, 'primary', '🎁');
  }

  animateCounter('pts-val', currentUser.points);
  animateCounter('manage-pts', currentUser.points);
}

/* ==========================================================================
   SETTINGS: SAVE TO SUPABASE
   ========================================================================== */
async function saveSettingsToDB() {
    if(!currentUser || !supabaseClient) return showToast("Please login first.", "warning");
    showLoader();
    
    const phoneInput = document.getElementById('set-phone').value;
    const bioInput = document.getElementById('set-bio').value;

    try {
        // We use .eq('email') as it is the safest unique identifier for updates
        const { error } = await supabaseClient
            .from('app_users')
            .update({ phone: phoneInput, bio: bioInput })
            .eq('email', currentUser.email);

        if(error) {
            console.error("Supabase Update Error:", error);
            showToast("Failed to sync data. Check console for details.", "danger", "❌");
        } else {
            // Update local storage so it persists without a refresh
            currentUser.phone = phoneInput; 
            currentUser.bio = bioInput;
            sessionStorage.setItem('civisync_user', JSON.stringify(currentUser));
            
            showToast("Profile Synced to Database! ☁️", "success", "✅");
            
            // Auto-refresh the profile UI if the function exists
            if (typeof renderProfile === 'function') renderProfile();
        }
    } catch(err) {
        console.error("Network Error:", err);
        showToast("Network connection lost.", "danger", "⚠️");
    } finally {
        hideLoader();
    }
}
async function runAutoEscalationEngine() {
  let db = await getDB();
  if(!db || db.length === 0) return;
  let now = new Date();
  
  for (let i of db) {
    if(i.status === 'resolved') continue;
    let created = new Date(i.created);
    let diffDays = Math.floor(Math.abs(now - created) / (1000 * 60 * 60 * 24));
    let needsUpdate = false; let updates = {};

    if (i.daysPending !== diffDays) { updates.daysPending = diffDays; needsUpdate = true; }

    let newEscLevel = 0;
    if(diffDays > 15 || i.upvotes > 50) newEscLevel = 3;
    else if (diffDays > 7) newEscLevel = 2;
    else if (diffDays > 3) newEscLevel = 1;

    if (i.escalationLevel !== newEscLevel) {
      updates.escalationLevel = newEscLevel;
      let newTimelineEvent = '';
      if(newEscLevel === 3) newTimelineEvent = 'Escalated to District Admin (Level 3)';
      if(newEscLevel === 2) newTimelineEvent = 'Escalated to Municipal Head (Level 2)';
      if(newEscLevel === 1) newTimelineEvent = 'Escalated to Ward Officer (Level 1)';
      
      if (newTimelineEvent && i.timeline && !i.timeline.find(t=>t.title.includes(newTimelineEvent))) {
        updates.timeline = [...i.timeline, {title: newTimelineEvent, date: new Date().toISOString(), type:'escalated'}];
      }
      needsUpdate = true;
    }
    if(needsUpdate) await updateDB(i.id, updates);
  }
}
/* ==========================================================================
   🔥 BEFORE/AFTER SLIDER LOGIC
   ========================================================================== */
function initBeforeAfterSlider() {
  const container = document.getElementById('mod-media-container');
  const sliderObj = document.getElementById('mod-ba-slider');
  const wrapper = document.getElementById('mod-img-after-wrapper');
  const handle = document.getElementById('mod-ba-handle');
  const afterImg = document.getElementById('mod-img-after');

  if (!container || !sliderObj || sliderObj.classList.contains('hidden')) return;

  // CRUCIAL: The inner image must match the exact width of the parent container
  // Otherwise, it gets squished when the wrapper shrinks!
  const updateImageWidth = () => { afterImg.style.width = `${container.offsetWidth}px`; };
  updateImageWidth();
  window.addEventListener('resize', updateImageWidth);

  let isDragging = false;

  const onDrag = (e) => {
    if (!isDragging) return;
    
    // Support both mouse and touch events
    let clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
    let rect = container.getBoundingClientRect();
    let x = clientX - rect.left;
    
    // Constrain the handle within the box bounds
    x = Math.max(0, Math.min(x, rect.width));
    
    // Calculate percentage and apply
    let percent = (x / rect.width) * 100;
    wrapper.style.width = `${percent}%`;
    handle.style.left = `${percent}%`;
  };

  // Attach event listeners
  container.addEventListener('mousedown', () => isDragging = true);
  container.addEventListener('touchstart', () => isDragging = true, {passive: true});
  window.addEventListener('mouseup', () => isDragging = false);
  window.addEventListener('touchend', () => isDragging = false);
  window.addEventListener('mousemove', onDrag);
  window.addEventListener('touchmove', onDrag, {passive: true});

  // GSAP Entry Animation (Slides from 0% to 50% to show users it's interactive)
  if (typeof gsap !== 'undefined') {
    gsap.fromTo([wrapper, handle], 
      { width: '0%', left: '0%' }, 
      { width: '50%', left: '50%', duration: 1.5, ease: "elastic.out(1, 0.75)", delay: 0.2 }
    );
  } else {
    wrapper.style.width = '50%';
    handle.style.left = '50%';
  }
}
/* ==========================================================================
   10. AUTHENTICATION & OAUTH (NOW WITH CRASH PROOFING)
   ========================================================================== */
function togglePassword(inputId) {
  const input = document.getElementById(inputId);
  if(input) { if(input.type === "password") input.type = "text"; else input.type = "password"; }
}

function switchAuthTab(type) {
  document.getElementById('area-cit').classList.toggle('hidden', type !== 'citizen'); 
  document.getElementById('form-adm').classList.toggle('hidden', type !== 'admin');
  document.getElementById('form-gov').classList.toggle('hidden', type !== 'gov');
  document.getElementById('form-super').classList.toggle('hidden', type !== 'super');
  
  ['cit', 'adm', 'gov', 'super'].forEach(t => {
    const btn = document.getElementById(`tab-${t}`);
    if(btn) { 
      if(t === type) { btn.style.borderBottomColor='var(--primary)'; btn.style.color='var(--primary)'; } 
      else { btn.style.borderBottomColor='transparent'; btn.style.color='var(--text-secondary)'; } 
    }
  });
}

function toggleCitAuth(action) {
  document.getElementById('form-cit-login').classList.toggle('hidden', action !== 'login'); 
  document.getElementById('form-cit-register').classList.toggle('hidden', action !== 'register');
  document.getElementById('btn-login-cit').style.background = action === 'login' ? 'var(--bg-surface)' : 'transparent';
  document.getElementById('btn-reg-cit').style.background = action === 'register' ? 'var(--bg-surface)' : 'transparent';
}

/* --- SOCIAL LOGIN (REAL GOOGLE AUTH) --- */
async function socialLogin(provider) {
  if(!supabaseClient) return showToast("Database not connected.", "warning", "🚫");

  showLoader();
  showToast(`Redirecting to ${provider}...`, 'primary', '🔗');
  
  try {
    const { data, error } = await supabaseClient.auth.signInWithOAuth({ 
      provider: provider, 
      options: { redirectTo: window.location.origin } 
    });
    
    if(error) { 
        hideLoader();
        alert(`Supabase Error: ${error.message}`); 
        return;
    }
  } catch (err) {
    hideLoader();
    alert("Execution Error: " + err.message);
  }
}

/* --- LOGIN OTP --- */
async function handleCitizenOTPFlow(e) {
  e.preventDefault(); 
  pendingLoginEmail = document.getElementById('cit-login-identifier').value.trim();
  if(!pendingLoginEmail) return showToast("Please enter a valid email.", "warning");

  showLoader();
  try {
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve({ error: { message: "TIMEOUT_FREEZE" } }), 30000));
    let {data, error} = await Promise.race([
        supabaseClient.from('app_users').select('*').eq('email', pendingLoginEmail).eq('role', 'citizen'),
        timeoutPromise
    ]);
    
    if (error && error.message === "TIMEOUT_FREEZE") {
        return alert("Database is taking too long to respond. Please verify your connection.");
    } else if(error) { return alert("Database Error: " + error.message); }
    
    if(!data || data.length === 0) { return showToast("Email not found! Please register first.", "warning", "⚠️"); }

    realGeneratedOTP = Math.floor(1000 + Math.random() * 9000).toString();
    console.log("🔐 YOUR LOGIN OTP IS:", realGeneratedOTP);

    document.getElementById('cit-login-step-1').classList.add('hidden'); 
    document.getElementById('cit-login-step-2').classList.remove('hidden');

    emailjs.send("service_olnd4m8", "template_z074pbn", { to_email: pendingLoginEmail, name: data[0].name, user_name: data[0].name, action_title: "Secure Login OTP", action_details: `Your Login OTP is: ${realGeneratedOTP}` }).then(() => {
      showToast(`OTP sent to your email!`, 'success', '📧'); 
    }).catch(() => { alert(`Email failed to send.\nYour OTP is: ${realGeneratedOTP}`); });

  } catch (err) { alert("CRITICAL ERROR: " + err.message); }
  finally { hideLoader(); }
}

async function verifyCitizenOTP() {
  const otpInput = document.getElementById('cit-login-otp').value.trim();
  if(otpInput !== realGeneratedOTP) return showToast("Incorrect OTP entered.", "warning", "❌");

  showLoader();
  try {
    let {data, error} = await supabaseClient.from('app_users').select('*').eq('email', pendingLoginEmail);

    if(error || !data || data.length === 0) throw new Error("Database fetch error.");

    currentUser = data[0]; 
    sessionStorage.setItem('civisync_user', JSON.stringify(currentUser)); 
    applyLoginUI(); navigate('track'); showToast('Login Successful!', 'success', '✅');
  } catch (err) { alert("VERIFICATION ERROR: " + err.message); }
  finally { hideLoader(); }
}

function reEnterEmail() { document.getElementById('cit-login-step-2').classList.add('hidden'); document.getElementById('cit-login-step-1').classList.remove('hidden'); }
function resendOTP() { showToast('Resending OTP...', 'primary', '🔄'); document.getElementById('cit-login-step-1').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }

async function handleAuth(e, type) {
  if(e) e.preventDefault(); if(!supabaseClient) return; 
  showLoader();
  let email, password, name;
  
  try {
      if(type === 'citizen_register') { 
        name = document.querySelectorAll('#form-cit-register input')[0].value; 
        email = document.querySelectorAll('#form-cit-register input')[1].value; 
        password = document.querySelectorAll('#form-cit-register input')[2].value;
        
        let {data: exist} = await supabaseClient.from('app_users').select('email').eq('email', email);
        if(exist && exist.length > 0) { return showToast("Email already registered!", "warning"); }
        
        let {data: newUser, error: insertError} = await supabaseClient.from('app_users').insert([{ name, email, password, role: 'citizen', points: 150 }]).select();
        
        if (insertError) { return alert("Failed to save user. Check DB Policies."); }

        currentUser = newUser[0]; 
        await logAudit('REGISTER', 'New citizen account created.');
        showToast('Account Created!', 'success'); finalizeLogin();
      } else {
        let formId = type === 'citizen_pwd' ? 'form-cit-login' : (type === 'admin' ? 'form-adm' : `form-${type}`);
        let inputs = document.getElementById(formId).querySelectorAll('input');
        email = inputs[0].value; password = inputs[1].value; 
        let checkRole = type === 'citizen_pwd' ? 'citizen' : type;
        
        let {data, error} = await supabaseClient.from('app_users').select('*').eq('email', email).eq('password', password).eq('role', checkRole);

        if(error || !data || data.length === 0) return showToast("Invalid Credentials", "warning");
        
        currentUser = data[0]; 
        await logAudit('LOGIN', `User logged in as ${checkRole}.`);
        showToast(`Logged in securely`, 'success'); finalizeLogin();
      }
  } catch (err) { alert("AUTH ERROR: " + err.message); }
  finally { hideLoader(); }
}

/* --- FORGOT PASSWORD --- */
function openForgotPassword() { document.getElementById('forgot-modal').classList.add('open'); }
function closeForgotModal() { document.getElementById('forgot-modal').classList.remove('open'); document.getElementById('forgot-step-1').classList.remove('hidden'); document.getElementById('forgot-step-2').classList.add('hidden'); }

async function requestPasswordReset(e) {
  e.preventDefault(); if(!supabaseClient) return;
  resetEmailMemory = document.getElementById('forgot-email').value.trim(); showLoader();

  try {
    let {data, error} = await supabaseClient.from('app_users').select('name').eq('email', resetEmailMemory);

    if(error || !data || data.length === 0) { return showToast("Email not found in our database.", "warning"); }
    
    resetOTPMemory = Math.floor(1000 + Math.random() * 9000).toString();
    document.getElementById('forgot-step-1').classList.add('hidden'); document.getElementById('forgot-step-2').classList.remove('hidden');

    emailjs.send("service_olnd4m8", "template_z074pbn", { to_email: resetEmailMemory, name: data[0].name, user_name: data[0].name, action_title: "Password Reset OTP", action_details: `Your reset OTP is: ${resetOTPMemory}` }).then(() => { showToast("Reset OTP sent!", "primary", "📧"); }).catch(() => { alert(`Your Reset OTP is: ${resetOTPMemory}`); });
  } catch (err) { alert("CRITICAL ERROR: " + err.message); }
  finally { hideLoader(); }
}

async function verifyResetOTP(e) {
  e.preventDefault(); if(!supabaseClient) return;
  if(document.getElementById('forgot-otp').value.trim() !== resetOTPMemory) { return showToast("Incorrect OTP.", "warning", "❌"); }
  showLoader();
  try {
    const newPwd = document.getElementById('forgot-new-pwd').value;
    let { error } = await supabaseClient.from('app_users').update({ password: newPwd }).eq('email', resetEmailMemory);
    if(error) { return alert("Failed to reset password: " + error.message); }
    showToast("Password Reset Successful! You can now log in.", "success", "✅"); closeForgotModal();
  } catch (err) { alert("VERIFICATION ERROR: " + err.message); }
  finally { hideLoader(); }
}

function finalizeLogin() { sessionStorage.setItem('civisync_user', JSON.stringify(currentUser)); applyLoginUI(); navigate(currentUser.role === 'citizen' ? 'track' : 'admin'); }
function logout() { sessionStorage.removeItem('civisync_user'); location.reload(); }

function applyLoginUI() {
  document.getElementById('btn-auth').classList.add('hidden'); 
  document.getElementById('user-menu-container').classList.remove('hidden');
  
  if (currentUser && currentUser.name) {
      document.getElementById('avatar-initials').innerText = currentUser.name.charAt(0).toUpperCase();
      document.getElementById('drop-name').innerText = currentUser.name; 
      document.getElementById('drop-email').innerText = currentUser.email;
  }
  document.querySelectorAll('.auth-req').forEach(el => el.classList.remove('hidden'));
  document.getElementById('btn-auth-mobile').classList.add('hidden');
  
  if(currentUser && currentUser.role === 'citizen') {
      const mobPts = document.getElementById('user-points-mobile');
      const mobPtsVal = document.getElementById('pts-val-mobile');
      if(mobPts) mobPts.classList.remove('hidden');
      if(mobPtsVal) mobPtsVal.innerText = currentUser.points || 0;
      
      // Hide admin links on mobile
      ['nav-mob-admin', 'nav-mob-gov', 'nav-mob-budget', 'nav-mob-superadmin', 'nav-mob-analytics'].forEach(id => { const el = document.getElementById(id); if(el) el.classList.add('hidden'); });
  }
  if(currentUser.role === 'citizen') { 
    document.getElementById('user-points').classList.remove('hidden'); 
    document.getElementById('pts-val').innerText = currentUser.points || 0; 
    ['nav-admin', 'nav-gov', 'nav-budget', 'nav-superadmin', 'nav-analytics', 'nav-integrations'].forEach(id => { const el = document.getElementById(id); if(el) el.classList.add('hidden'); });
  } else if(currentUser.role === 'admin') { 
    ['nav-points', 'nav-gov', 'nav-leaderboard', 'nav-ngo', 'nav-superadmin', 'user-points'].forEach(id => { const el = document.getElementById(id); if(el) el.classList.add('hidden'); });
  } else if(currentUser.role === 'gov') {
    ['nav-points', 'nav-admin', 'nav-leaderboard', 'nav-ngo', 'nav-superadmin', 'nav-integrations', 'user-points'].forEach(id => { const el = document.getElementById(id); if(el) el.classList.add('hidden'); });
    document.getElementById('gov-logged-role').innerText = currentUser.name;
  } else if(currentUser.role === 'super') {
    ['nav-points', 'nav-leaderboard', 'nav-ngo', 'user-points'].forEach(id => { const el = document.getElementById(id); if(el) el.classList.add('hidden'); });
  }
}

/* ==========================================================================
   11. NAVIGATION ROUTER & LEADERBOARD ENGINE
   ========================================================================== */
let globalLeaderboardData = [];
let currentLBSort = 'points';

async function renderLeaderboard() {
  if (!supabaseClient) return showToast("Database offline.", "warning");
  
  try {
    const { data, error } = await supabaseClient
      .from('app_users')
      .select('id, name, email, role, points, reported, volunteered')
      .eq('role', 'citizen');
      
    if (error) throw error;
    globalLeaderboardData = data || [];
    updateLeaderboardUI();
  } catch (err) {
    console.error("Leaderboard fetch error:", err);
  }
}

function sortLeaderboard(metric, element) {
  currentLBSort = metric;
  const pills = element.parentElement.querySelectorAll('.tab-pill');
  pills.forEach(p => p.classList.remove('active'));
  element.classList.add('active');
  updateLeaderboardUI();
}

function updateLeaderboardUI() {
  if (globalLeaderboardData.length === 0) return;

  const sortedUsers = [...globalLeaderboardData].sort((a, b) => (b[currentLBSort] || 0) - (a[currentLBSort] || 0));
  const top3 = sortedUsers.slice(0, 3);
  
  const renderPodium = (el, user, rank) => {
    if(!el) return;
    if(!user) { el.classList.add('hidden'); return; }
    
    el.classList.remove('hidden');
    el.className = `podium-col rank-${rank}`;
    el.innerHTML = `
      <div class="podium-avatar">${user.name.charAt(0).toUpperCase()}</div>
      <div class="text-sm font-bold mt-2 mb-1" style="color:var(--text-primary); text-align:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; width:100%;">${user.name}</div>
      <div class="podium-step">
        <span style="font-size:1.5rem;">#${rank}</span>
        <span class="text-xs" style="opacity:0.8;">${user[currentLBSort] || 0} ${currentLBSort}</span>
      </div>
    `;
  };

  renderPodium(document.getElementById('podium-1'), top3[0], 1);
  renderPodium(document.getElementById('podium-2'), top3[1], 2);
  renderPodium(document.getElementById('podium-3'), top3[2], 3);

  if (typeof gsap !== 'undefined') {
    gsap.fromTo('.podium-step', { height: 0, opacity: 0 }, { height: "auto", opacity: 1, duration: 0.8, stagger: 0.2, ease: "back.out(1.5)" });
    gsap.fromTo('.podium-avatar', { scale: 0 }, { scale: 1, duration: 0.5, stagger: 0.2, ease: "back.out(2)" });
  }

  const listContainer = document.getElementById('lb-list-container');
  if (listContainer) {
    const restUsers = sortedUsers.slice(3);
    listContainer.innerHTML = restUsers.map((u, index) => `
      <div class="lb-list-item">
        <div style="display:flex; align-items:center; gap:1rem;">
          <div class="lb-rank-badge">${index + 4}</div>
          <div class="font-bold">${u.name}</div>
        </div>
        <div class="font-semibold" style="color:var(--primary);">${u[currentLBSort] || 0} <span class="text-xs text-muted">${currentLBSort}</span></div>
      </div>
    `).join('');
  }

  const stickyFooter = document.getElementById('lb-current-user-sticky');
  if (stickyFooter && currentUser) {
    const myRankIndex = sortedUsers.findIndex(u => u.email === currentUser.email);
    if (myRankIndex !== -1) {
      const myData = sortedUsers[myRankIndex];
      stickyFooter.innerHTML = `
        <div style="display:flex; align-items:center; gap:1rem;">
          <div class="lb-rank-badge" style="background:var(--warning); color:white; border:none;">${myRankIndex + 1}</div>
          <div>
            <div class="font-bold" style="color:#92400e;">${myData.name} (You)</div>
            <div class="text-xs" style="color:#b45309;">Keep reporting to move up!</div>
          </div>
        </div>
        <div class="font-bold" style="color:#92400e; font-size:1.2rem;">${myData[currentLBSort] || 0} <span class="text-sm">pts</span></div>
      `;
    }
  }
}

async function reRenderAllActive() {
  if(document.getElementById('view-track') && document.getElementById('view-track').classList.contains('active')) await renderTrack();
  if(document.getElementById('view-admin') && document.getElementById('view-admin').classList.contains('active')) await renderAdmin();
  if(document.getElementById('view-budget') && document.getElementById('view-budget').classList.contains('active')) await renderBudget();
  if(document.getElementById('view-ngo') && document.getElementById('view-ngo').classList.contains('active')) await renderNgo();
  if(document.getElementById('view-analytics') && document.getElementById('view-analytics').classList.contains('active')) await renderAnalytics();
  if(document.getElementById('view-leaderboard') && document.getElementById('view-leaderboard').classList.contains('active')) await renderLeaderboard();
  if(document.getElementById('view-gov') && document.getElementById('view-gov').classList.contains('active')) await renderGov();
  if(document.getElementById('view-transparency') && document.getElementById('view-transparency').classList.contains('active')) await renderTransparency();
  if(document.getElementById('view-superadmin') && document.getElementById('view-superadmin').classList.contains('active')) await renderSuperAdmin();
  if(document.getElementById('view-points') && document.getElementById('view-points').classList.contains('active')) await renderPointsHistory();
}

async function navigate(viewId) {
  showLoader();
  const loaderFailsafe = setTimeout(hideLoader, 3000);

  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const targetView = document.getElementById(`view-${viewId}`); 
  
  if(targetView) {
      targetView.classList.add('active');
      console.log(`✅ Successfully mounted view: ${viewId}`);
  } else {
      console.error(`❌ ERROR: Could not find HTML element with id: view-${viewId}`);
  }
  
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  const navLink = document.getElementById(`nav-${viewId}`); 
  if(navLink) navLink.classList.add('active');

  try {
      if(viewId === 'team') initTeam3D();
      if(viewId === 'support') initSupport3D(); // <--- CRITICAL LINE
      if(viewId === 'landing') { triggerHeroAnimation(); triggerTypewriter(); }
      if(viewId === 'track') await renderTrack();
      if(viewId === 'map') await initDedicatedMap();
      if(viewId === 'gov') await renderGov();
      if(viewId === 'transparency') await renderTransparency();
      if(viewId === 'admin') await renderAdmin();
      if(viewId === 'analytics') await renderAnalytics();
      if(viewId === 'ngo') await renderNgo();
      if(viewId === 'budget') await renderBudget();
      if(viewId === 'superadmin') await renderSuperAdmin();
      if(viewId === 'leaderboard') await renderLeaderboard();
      if(viewId === 'points') await renderPointsHistory();

      // if(viewId === 'profile' && currentUser) {
      //   document.getElementById('prof-name').innerText = currentUser.name || "User"; 
      // Change this existing block:
      if(viewId === 'profile' && currentUser) {
         await renderProfile(); // <--- Replaces all the old hardcoded DOM updates
      
        // ... rest of your profile code ...
      }
      
      const canvas3D = document.getElementById('city-3d-canvas');
      if (canvas3D) {
        canvas3D.classList.add('active');
        if (typeof gsap !== 'undefined') {
            gsap.fromTo(canvas3D, { opacity: 0.4 }, { opacity: 1, duration: 1 });
        }
      }
  } catch (error) {
      console.error("Navigation Error:", error);
  } finally {
      window.scrollTo(0,0);
      setTimeout(() => { initScrollAnimations(); clearTimeout(loaderFailsafe); hideLoader(); }, 200);
  }
}
/* ==========================================================================
   12. REPORT WIZARD
   ========================================================================== */
function nextReportStep(targetStep) {
  document.querySelectorAll('.form-step').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.step').forEach(el => el.classList.remove('active'));
  const targetForm = document.getElementById(`form-step-${targetStep}`); 
  if(targetForm) targetForm.classList.remove('hidden');
  
  const stepInd = document.getElementById(`step-${targetStep}-ind`);
  if(stepInd) stepInd.classList.add('active');
  
  if(typeof gsap !== 'undefined' && targetForm) gsap.fromTo(targetForm, { x: 50, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: "power2.out" });
}

function getLocationWithAnim() {
  const btn = document.getElementById('btn-gps'); 
  if(!btn) return;

  btn.innerHTML = "⏳ Locking Satellites...";
  if(typeof gsap !== 'undefined') gsap.to(btn, { scale: 0.95, duration: 0.3, yoyo: true, repeat: -1 });

  if(navigator.geolocation) {
    
    // 🔥 THE SECRET SAUCE: High-Accuracy Configuration
    const geoOptions = {
      enableHighAccuracy: true, // Forces device to use GPS hardware instead of just Wi-Fi/IP
      timeout: 15000,           // Gives it 15 seconds to find a deep satellite lock
      maximumAge: 0             // Forces a brand-new read, completely ignoring cached locations
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => { 
        const locInput = document.getElementById('repLoc');
        
        // Changed toFixed(4) to toFixed(6) for pinpoint sub-meter street accuracy!
        if(locInput) locInput.value = `Lat: ${pos.coords.latitude.toFixed(6)} | Lng: ${pos.coords.longitude.toFixed(6)}`; 
        
        if(typeof gsap !== 'undefined') gsap.killTweensOf(btn);
        btn.style.transform = "scale(1)"; 
        btn.innerHTML = "✅ Pinpoint Locked"; 
        btn.style.background = "var(--success)"; 
        btn.style.borderColor = "var(--success)";
        
        showToast("High-accuracy GPS lock acquired!", "success", "🛰️");
        // --- 🗺️ WARD & AREA AUTO-DETECTION MODULE ---
        const areaInput = document.getElementById('repArea');
        const wardInput = document.getElementById('repWard');
        const statusText = document.getElementById('ward-status-text');
        
        if (areaInput && wardInput && statusText) {
            statusText.style.display = 'block';
            statusText.innerText = "📡 Cross-referencing municipal grid via satellite...";
            statusText.style.color = "var(--primary)";
            
            // Hit the OpenStreetMap Reverse Geocoding API
            fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&zoom=14&addressdetails=1`)
            .then(res => res.json())
            .then(data => {
                if(data && data.address) {
                    // Extract the most relevant neighborhood/suburb name
                    let area = data.address.suburb || data.address.neighbourhood || data.address.city_district || data.address.city || "Unmapped Zone";
                    areaInput.value = area;
                    
                    // Simulate a dynamic Ward Number based on the coordinates for the prototype
                    let simulatedWard = "W-" + (Math.abs(Math.floor(pos.coords.latitude * 100)) % 50 + 1).toString().padStart(2, '0');
                    wardInput.value = simulatedWard;
                    
                    statusText.innerText = "✅ Grid matched. Area and Ward locked.";
                    statusText.style.color = "var(--success)";
                    
                    // Premium GSAP Flash Effect
                    if(typeof gsap !== 'undefined') {
                        gsap.fromTo([areaInput, wardInput], 
                            { backgroundColor: 'rgba(139, 92, 246, 0.3)' }, 
                            { backgroundColor: 'rgba(0,0,0,0.02)', duration: 1.5, ease: "power2.out" }
                        );
                    }
                }
            })
            .catch(err => {
                console.error("Geocoding Error:", err);
                statusText.innerText = "⚠️ Satellite lookup failed. Please use manual override.";
                statusText.style.color = "var(--danger)";
            });
        }
      }, 
      (error) => { 
        if(typeof gsap !== 'undefined') gsap.killTweensOf(btn); 
        btn.style.transform = "scale(1)";
        btn.innerHTML = "❌ Lock Failed"; 
        btn.style.background = "var(--danger)";
        btn.style.borderColor = "var(--danger)";
        
        // Provide exact error feedback to the user so they know WHY it failed
        let errorMsg = "Could not find location.";
        if(error.code === 1) errorMsg = "Location access denied by user. Please enable GPS permissions.";
        if(error.code === 2) errorMsg = "GPS hardware or network is currently unavailable.";
        if(error.code === 3) errorMsg = "Satellite timeout. Please move to an open area and try again.";
        
        showToast(errorMsg, "danger", "⚠️");
      },
      geoOptions // We must pass the options array here!
    ); 
  } else {
    showToast("Geolocation is not supported by your browser.", "warning", "🚫");
  }
}
let currentAISeverity = null;

function handleImageUpload(e) { 
  const file = e.target.files[0];
  if(file) {
    const reader = new FileReader();
    reader.onload = function(event) {
      const img = new Image();
      img.onload = function() {
        const canvas = document.createElement('canvas'); 
        const ctx = canvas.getContext('2d');
        const scaleSize = 600 / img.width; 
        canvas.width = 600; 
        canvas.height = img.height * scaleSize;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        currentFileBase64 = canvas.toDataURL('image/jpeg', 0.5);
        
        startAIVisionScan(currentFileBase64);
      }
      img.src = event.target.result;
    }
    reader.readAsDataURL(file);
  }
}
function toggleWardManualMode() {
    const toggle = document.getElementById('ward-manual-toggle');
    const areaInput = document.getElementById('repArea');
    const wardInput = document.getElementById('repWard');
    const grid = document.getElementById('ward-inputs-grid');
    const statusText = document.getElementById('ward-status-text');
    
    if (toggle.checked) {
        // Unlock inputs for manual editing
        areaInput.removeAttribute('readonly');
        wardInput.removeAttribute('readonly');
        grid.classList.add('ward-inputs-manual');
        
        if (statusText) statusText.style.display = 'none';
        showToast("Manual override engaged. Inputs unlocked.", "primary", "✍️");
        
        if(typeof gsap !== 'undefined') {
            gsap.to(grid, {scale: 1.02, duration: 0.15, yoyo: true, repeat: 1});
        }
    } else {
        // Lock inputs back down
        areaInput.setAttribute('readonly', 'true');
        wardInput.setAttribute('readonly', 'true');
        grid.classList.remove('ward-inputs-manual');
        showToast("Auto-detection engaged. Fields locked.", "success", "🔒");
    }
}
function startAIVisionScan(imgSrc) {
   const uploadBox = document.querySelector('.file-upload-box');
   const category = document.getElementById('repCat').value || 'Unknown Anomaly';
   const uploadStatus = document.getElementById('uploadStatus');

   uploadBox.style.padding = "0";
   uploadBox.style.border = "1px solid var(--primary)";
   
   // RE-INJECT INPUT & ADD CHANGE BUTTON OVERLAY
   uploadBox.innerHTML = `
      <input type="file" id="repFile" accept="image/*" style="display:none;" onchange="handleImageUpload(event)">
      
      <div style="position:relative; width:100%; height:220px; overflow:hidden; border-radius: var(--radius-md) var(--radius-md) 0 0;" onclick="document.getElementById('repFile').click()">
         <img src="${imgSrc}" style="width:100%; height:100%; object-fit:cover; filter: grayscale(30%) contrast(120%) brightness(0.8);" />
         <div class="ai-laser-scan"></div>
         <div class="ai-scan-overlay">
            <p class="cyber-text" style="font-size:0.75rem; margin:0; color: var(--primary-light);">👁️ NEURAL NET ANALYZING PIXELS...</p>
         </div>
         
         <div style="position:absolute; bottom:10px; right:10px; background:rgba(0,0,0,0.7); color:white; padding:6px 12px; border-radius:50px; font-size:0.8rem; cursor:pointer; border:1px solid rgba(255,255,255,0.3); backdrop-filter: blur(4px);">
            🔄 Change Image
         </div>
      </div>
      <div id="ai-results-panel" class="vision-box-anim" style="padding: 1.25rem; text-align:left; display:none; background: var(--bg-surface);"></div>
   `;

   setTimeout(() => {
      const laser = document.querySelector('.ai-laser-scan');
      if(laser) laser.style.display = 'none';
      const overlayText = document.querySelector('.ai-scan-overlay p');
      if(overlayText) overlayText.innerText = "SCAN COMPLETE";

      const score = Math.floor(Math.random() * 25) + 70;
      const riskLevel = score > 85 ? 'CRITICAL' : 'HIGH';
      const riskColor = score > 85 ? 'var(--danger)' : 'var(--warning)';

      let analysisText = "";
      if(category === 'Pothole') analysisText = `Estimated crater width: ~${Math.floor(Math.random()*40)+20}cm. Sub-surface structural damage detected. Immediate asphalt fill advised.`;
      else if(category === 'Water Leak') analysisText = `Flow rate anomaly detected. Surface pooling spans ~${Math.floor(Math.random()*5)+2} sq meters. Severe erosion risk to foundation.`;
      else if(category === 'Electrical') analysisText = `Exposed infrastructure compromise detected. Arc-flash shock hazard zone identified within 2m radius.`;
      else if(category === 'Garbage') analysisText = `Bio-hazard volume estimated at ~${Math.floor(Math.random()*40)+15}kg. Sanitation and vector-borne disease threat level elevated.`;
      else if(category === 'Drainage') analysisText = `Blockage detected at 85% capacity. Secondary flooding imminent in next rain cycle.`;
      else analysisText = `Structural anomaly mapped. Public safety risk parameters exceeded acceptable municipal thresholds.`;

      currentAISeverity = { score: score, risk: riskLevel, details: analysisText };

      const resultsPanel = document.getElementById('ai-results-panel');
      resultsPanel.style.display = 'block';
      resultsPanel.innerHTML = `
         <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
            <span class="text-xs font-bold" style="color:var(--text-secondary); letter-spacing: 1px;">AI DAMAGE REPORT</span>
            <span class="badge" style="background: rgba(239, 68, 68, 0.1); color: ${riskColor}; border: 1px solid ${riskColor}; font-family:monospace; font-size:0.9rem;">SCORE: ${score}/100</span>
         </div>
         <h4 style="color:${riskColor}; font-size:1rem; margin-bottom:0.5rem;">RISK LEVEL: ${riskLevel}</h4>
         <p class="text-sm text-muted" style="line-height:1.6; border-left: 3px solid ${riskColor}; padding-left: 10px;">${analysisText}</p>
      `;

      if(uploadStatus) uploadStatus.innerHTML = "<span class='text-success font-bold' style='margin-top: 10px; display:block;'>✅ Image encrypted. Ready for Uplink.</span>";
   }, 2500);
}

/* ==========================================================================
   🎙️ UPGRADED AI DICTATION ENGINE
   ========================================================================== */
function startDictation() {
    // Check for standard SpeechRecognition or Webkit fallback
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = 'en-IN'; // Optimized for Indian English/Hinglish accents
        
        const b = document.getElementById('btnMic'); 
        if(b) b.classList.add('recording');
        
        // Let the user know the mic is hot
        showToast("🎙️ Listening... Please speak now.", "primary");

        rec.onresult = (e) => { 
            const descEl = document.getElementById('repDesc');
            if(descEl) {
                // Add a space if there's already text in the box
                descEl.value += (descEl.value ? ' ' : '') + e.results[0][0].transcript; 
            }
            triggerAICategorization(); 
            if(b) b.classList.remove('recording'); 
            showToast("Speech captured & analyzed!", "success", "✨");
        };
        
        rec.onerror = (e) => { 
            console.error("Speech API Error:", e.error);
            if(b) b.classList.remove('recording');
            
            // Translate technical errors into user-friendly Toasts
            if(e.error === 'not-allowed') {
                showToast("Microphone blocked. Please allow mic access in your browser URL bar.", "danger", "🚫");
            } else if (e.error === 'no-speech') {
                showToast("No speech detected. Please click the mic and try again.", "warning", "🔇");
            } else {
                showToast(`Voice capture failed: ${e.error}`, "danger", "⚠️");
            }
        };
        
        rec.onend = () => {
            if(b) b.classList.remove('recording'); // Failsafe to remove the glowing recording state
        };

        rec.start(); 
    } else {
        showToast("Voice dictation is not supported in this browser. Try Chrome or Edge.", "warning", "🚫");
    }
}

function triggerAICategorization() {
  const descEl = document.getElementById('repDesc'); 
  const categorySelect = document.getElementById('repCat'); 
  const aiTag = document.getElementById('aiTag');
  
  if(!descEl || !categorySelect || !aiTag) return;
  
  const text = descEl.value.toLowerCase(); 
  let foundCategory = null;

  const keywordMap = {
    'Pothole': ['pothole', 'crack', 'road', 'asphalt', 'street', 'pavement', 'sinkhole', 'crater'],
    'Water Leak': ['water', 'leak', 'pipe', 'burst', 'flooding', 'hydrant', 'sewer', 'plumbing', 'puddle', 'spill'],
    'Electrical': ['light', 'dark', 'wire', 'spark', 'power', 'electricity', 'pole', 'transformer', 'outage', 'shock'],
    'Garbage': ['garbage', 'trash', 'waste', 'dump', 'smell', 'litter', 'debris', 'bin', 'sanitation', 'dead animal'],
    'Drainage': ['drain', 'clog', 'overflow', 'gutter', 'sewage', 'blockage', 'flood'],
    'Traffic': ['signal', 'sign', 'traffic', 'accident', 'intersection', 'crosswalk', 'speeding', 'blind spot']
  };

  for (const [category, keywords] of Object.entries(keywordMap)) {
    if (keywords.some(kw => text.includes(kw))) {
      foundCategory = category;
      break;
    }
  }

  if (foundCategory && categorySelect.value !== foundCategory) {
    categorySelect.value = foundCategory;
    
    aiTag.innerText = `✨ AI Routed: ${foundCategory}`;
    aiTag.style.display = 'inline-block';
    
    if (typeof gsap !== 'undefined') {
      gsap.fromTo(aiTag, { scale: 0.8, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3 });
      setTimeout(() => gsap.to(aiTag, { opacity: 0, duration: 0.5, onComplete: () => aiTag.style.display = 'none' }), 4000);
    } else {
      setTimeout(() => aiTag.style.display = 'none', 4000);
    }
  }
}

async function submitReport(e) {
  e.preventDefault(); 
  triggerWarpSpeed(); 
  showLoader();
  const cat = document.getElementById('repCat').value; 
  const descEl = document.getElementById('repDesc');
  const desc = descEl ? descEl.value.toLowerCase() : "";
  const routing = {'Pothole':'Public Works', 'Water Leak':'Water Department', 'Electrical':'Electrical', 'Garbage':'Sanitation', 'Drainage':'Public Works', 'Traffic':'Traffic'};
  let calcPrio = 'medium';
  if(cat === 'Drainage' || desc.includes('school') || desc.includes('critical') || desc.includes('danger')) calcPrio = 'high'; 
  if(cat === 'Water Leak') calcPrio = 'high';

  const newId = `ISS00${Math.floor(Math.random()*900)+100}`;
  const issue = { 
    id: newId, 
    title: document.getElementById('repTitle').value, 
    category: cat, 
    desc: document.getElementById('repDesc').value, 
    location: document.getElementById('repLoc').value, 
    ward_no: document.getElementById('repWard').value || 'Unassigned',
    area: document.getElementById('repArea').value || 'Unknown',
    priority: calcPrio, 
    status: 'pending', 
    created: new Date().toISOString(), 
    daysPending: 0, 
    escalationLevel: 0, 
    upvotes: 0, 
    dept: routing[cat] || 'General', 
    img: currentFileBase64, 
    lat: 31.63 + (Math.random()*0.02 - 0.01), 
    lng: 74.87 + (Math.random()*0.02 - 0.01), 
    budget: 'Pending Budget Constraint', 
    tempAction: '', 
    volunteers: 0, 
    schedule: 'Awaiting Assessment', 
    timeline: [{title: 'Complaint Submitted', date: new Date().toISOString(), type:'active'}], 
    comments: [],
    reporter_email: currentUser ? currentUser.email : null,
    reporter_name: currentUser ? currentUser.name : 'Anonymous'
  };
  
  try {
    if (!navigator.onLine) {
      const transaction = offlineDB.transaction("pending_reports", "readwrite");
      transaction.objectStore("pending_reports").add(issue);
      showToast('No connection. Report saved locally and will auto-sync when online.', 'warning', '📶');
    } else {
      if(!supabaseClient) throw new Error("Database not connected.");
      const { error } = await supabaseClient.from('issues').insert([issue]);
      if(error) throw error;
      showToast(`Report published! AI Assigned Priority: ${calcPrio.toUpperCase()}`, 'success', '🚀');
    }

    if(currentUser) {
       await logAudit('REPORT_CREATED', `Created issue ${newId}.`);
       await updateUserStats(10, 1, 0, 'Reported a Civic Issue'); 
       if(navigator.onLine) {
          dispatchEmail(currentUser.email, currentUser.name, "Issue Report Confirmation", `Your issue "${issue.title}" has been successfully logged. ID: ${issue.id}. You earned 10 Points!`);
       }
    }

    e.target.reset(); 
    currentFileBase64 = 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80'; 
    const stat = document.getElementById('uploadStatus'); if(stat) stat.innerText = '';
    currentAISeverity = null; 
    
    // UI RESET FIX: Restore the upload box to its default empty state
    const uploadBox = document.querySelector('.file-upload-box');
    if (uploadBox) {
        uploadBox.style.padding = "2rem";
        uploadBox.style.border = "2px dashed var(--border)";
        uploadBox.innerHTML = `
            <input type="file" id="repFile" accept="image/*" style="display:none;" onchange="handleImageUpload(event)">
            <div class="animated-icon scanner-line" style="font-size: 3rem; margin-bottom: 10px;">📸</div>
            <p class="font-medium">Click to initialize image uplink</p>
            <p id="uploadStatus" class="text-success text-sm font-bold mt-2"></p>
        `;
    }
    
    nextReportStep(1); 
    if(navigator.onLine) await runAutoEscalationEngine(); 
    navigate('track');

  } catch (err) { 
    console.error("SUPABASE REJECTION DETAILS:", err); 
    alert("System Error: " + (err.message || err.details || JSON.stringify(err)));
    showToast('Failed to save report.', 'danger', '⚠️'); 
  } finally { 
    hideLoader(); 
  }
}
/* ==========================================================================
   🛡️ REPORT WIZARD VALIDATION GATEKEEPER (FIXED FOR CORRECT UI TABS)
   ========================================================================== */
function validateAndNext(currentStep, targetStep) {
    let isValid = true;
    
    if (currentStep === 1) {
        // STEP 1 is GEO-LOCATION
        const loc = document.getElementById('repLoc')?.value.trim();
        
        if (!loc || !loc.includes('Lat')) { 
            showToast("Please lock your GPS coordinates first.", "warning", "🛰️"); 
            isValid = false; 
        }
    } 
    else if (currentStep === 2) {
        // STEP 2 is AI DETAILS
        const title = document.getElementById('repTitle')?.value.trim();
        const cat = document.getElementById('repCat')?.value;
        const desc = document.getElementById('repDesc')?.value.trim();
        
        if (!title) { 
            showToast("Please enter an issue title.", "warning", "⚠️"); 
            isValid = false; 
        } else if (!cat) { 
            showToast("Please select a category.", "warning", "⚠️"); 
            isValid = false; 
        } else if (!desc) {
            showToast("Please provide a short description.", "warning", "⚠️"); 
            isValid = false;
        }
    }
    else if (currentStep === 3) {
        // STEP 3 is MEDIA EVIDENCE
        const hasImage = currentFileBase64 !== 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80';
        
        if (!hasImage) { 
            showToast("Please upload a photo of the issue.", "warning", "📸"); 
            isValid = false; 
        }
    }

    // Only move the UI forward if the current step passed the checks
    if (isValid) {
        nextReportStep(targetStep);
    }
}
/* ==========================================================================
   13. TRACKING GRIDS & MAPS
   ========================================================================== */
async function setTrackTab(tab, el) { trackTabActive = tab; document.querySelectorAll('.tab-pill').forEach(t=>t.classList.remove('active')); el.classList.add('active'); await renderTrack(); }

function switchTrackView(v) {
  const isL = v === 'list'; const contL = document.getElementById('track-list-container'); const contM = document.getElementById('track-map-container');
  if(contL) contL.classList.toggle('hidden',!isL); if(contM) contM.classList.toggle('hidden',isL);
  const btnL = document.getElementById('btn-list-view'); const btnM = document.getElementById('btn-map-view');
  if(btnL && btnM) {
    if(isL) { btnL.style.background = 'var(--bg-app)'; btnL.style.color = 'var(--primary)'; btnL.style.fontWeight = '600'; btnM.style.background = 'transparent'; btnM.style.color = 'var(--text-secondary)'; btnM.style.fontWeight = '500'; } 
    else { btnM.style.background = 'var(--bg-app)'; btnM.style.color = 'var(--primary)'; btnM.style.fontWeight = '600'; btnL.style.background = 'transparent'; btnL.style.color = 'var(--text-secondary)'; btnL.style.fontWeight = '500'; initMap(); }
  }
}

function getBadgeHTML(t, v) { if(t === 'status') return `<span class="badge badge-${v.replace(' ','-')} status-badge">${v.toUpperCase()}</span>`; return `<span class="badge badge-${v}">${v}</span>`; }

async function renderTrack() {
  const cont = document.getElementById('track-list-container');
  
  if (cont) {
    const singleSkeleton = `
      <div class="skeleton-card">
        <div class="skel-img"></div>
        <div class="skel-content">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div class="skel-line short"></div>
            <div class="skel-badge"></div>
          </div>
          <div class="skel-line title"></div>
          <div class="skel-line medium"></div>
          <div style="margin-top:auto; display:flex; justify-content:space-between; border-top:1px solid var(--border); padding-top:1rem;">
            <div class="skel-badge" style="width: 80px;"></div>
            <div class="skel-line short" style="width: 25%;"></div>
          </div>
        </div>
      </div>
    `;
    cont.innerHTML = singleSkeleton.repeat(6);
  }
  
  hideLoader();
  await new Promise(resolve => setTimeout(resolve, 800));

  let db = await getDB();
  
  const elAll = document.getElementById('cnt-all'); if(elAll) elAll.innerText = db.length; 
  const elPen = document.getElementById('cnt-pen'); if(elPen) elPen.innerText = db.filter(i=>i.status==='pending').length; 
  const elProg = document.getElementById('cnt-prog'); if(elProg) elProg.innerText = db.filter(i=>i.status==='in progress').length; 
  const elRes = document.getElementById('cnt-res'); if(elRes) elRes.innerText = db.filter(i=>i.status==='resolved').length;
  
  const searchEl = document.getElementById('trackSearch'); const catEl = document.getElementById('trackCatFilter');
  let search = ''; let cat = ''; if(searchEl) search = searchEl.value.toLowerCase(); if(catEl) cat = catEl.value;

  if(search) db = db.filter(i => i.title.toLowerCase().includes(search) || i.desc.toLowerCase().includes(search));
  if(cat) db = db.filter(i => i.category === cat);
  if(trackTabActive !== 'All') db = db.filter(i => i.status === trackTabActive);
  
  if(!cont) return;
  if(db.length === 0) { cont.innerHTML = '<p class="text-muted" style="grid-column: 1/-1; text-align:center; padding: 2rem;">No issues found matching your filters.</p>'; return; }
  
  cont.innerHTML = db.map(i => `
    <div class="issue-card-clean" onclick="openModal('${i.id}')">
      <div class="issue-img-wrapper">${getBadgeHTML('status', i.status)}<img src="${i.img}" onerror="this.src='https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80'"></div>
      <div class="issue-card-content">
        <div style="display:flex; justify-content:space-between; margin-bottom:0.5rem;"><span class="text-xs text-muted font-monospace">${i.id}</span>${getBadgeHTML('priority', i.priority)}</div>
        <h3 style="font-size:1.05rem; margin-bottom:0.5rem;">${i.title}</h3>
        ${i.budget.includes('Pending') ? `<span style="font-size:0.75rem; color:#b45309; background:#fef3c7; padding:2px 6px; border-radius:4px; margin-bottom:10px; display:inline-block;">⚠️ Budget Delayed</span>` : ''}
        ${i.status === 'pending' ? `<p class="text-xs text-danger font-medium mb-2">Pending: ${i.daysPending} days ${i.escalationLevel > 0 ? `(Escalated L${i.escalationLevel})` : ''}</p>` : ''}
        <div style="display:flex; justify-content:space-between; border-top:1px solid var(--border); padding-top:0.75rem; margin-top:auto;"><span class="badge badge-outline">${i.category}</span><span class="text-xs text-primary font-medium">⬆ ${i.upvotes} Upvotes</span></div>
      </div>
    </div>`).join('');
}

async function initMap() { 
  const mapEl = document.getElementById('leaflet-map'); if(!mapEl) return;
  if(!mapInstance){ mapInstance = L.map('leaflet-map').setView([31.634, 74.872], 13); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapInstance); }
  mapInstance.eachLayer(l => { if(l instanceof L.Marker) mapInstance.removeLayer(l); });
  
  let db = await getDB();
  db.forEach(i => {
    if(i.lat && i.lng) {
      const color = i.priority==='high' ? '#ef4444' : (i.priority==='medium' ? '#f59e0b' : '#10b981');
      const pulseClass = i.priority === 'high' ? 'pulse-high-priority' : '';
      const icon = L.divIcon({
          className: 'custom-icon', 
          html: `<div class="${pulseClass}" style="background:${color}; width:16px; height:16px; border-radius:50%; border:2px solid white; box-shadow:0 0 4px rgba(0,0,0,0.4);"></div>`
      });
      L.marker([i.lat, i.lng], {icon}).addTo(mapInstance).bindPopup(`<b>${i.id}</b><br>${i.category}<br><button class="btn btn-outline text-xs" style="margin-top:5px;" onclick="openModal('${i.id}')">View Details</button>`);
    }
  });
  setTimeout(() => mapInstance.invalidateSize(), 100);
}

async function initDedicatedMap() { 
  const mapEl = document.getElementById('dedicated-map'); if(!mapEl) return;
  if(!dedicatedMapInstance){ dedicatedMapInstance = L.map('dedicated-map').setView([31.634, 74.872], 13); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(dedicatedMapInstance); }
  dedicatedMapInstance.eachLayer(l => { if(l instanceof L.Marker) dedicatedMapInstance.removeLayer(l); });
  truckTweens.forEach(t => t.kill()); truckTweens = [];

  let db = await getDB();
  db.forEach(i => {
    if(!i.lat) return;
    const color = i.priority==='high' ? '#ef4444' : (i.priority==='medium' ? '#f59e0b' : '#10b981');
    const pulseClass = i.priority === 'high' ? 'pulse-high-priority' : '';
    const icon = L.divIcon({
        className: 'custom-icon', 
        html: `<div class="${pulseClass}" style="background:${color}; width:16px; height:16px; border-radius:50%; border:2px solid white; box-shadow:0 0 4px rgba(0,0,0,0.4);"></div>`
    });
    L.marker([i.lat, i.lng], {icon}).addTo(dedicatedMapInstance).bindPopup(`<b>${i.title}</b><br><button class="btn btn-outline text-xs" onclick="openModal('${i.id}')">View</button>`);

    if(i.status === 'in progress') {
      let startLat = i.lat - 0.015; let startLng = i.lng - 0.015; 
      let tIcon = L.divIcon({className: 'truck-icon', html: '🚚'});
      let tMarker = L.marker([startLat, startLng], {icon: tIcon}).addTo(dedicatedMapInstance);
      let pos = {lat: startLat, lng: startLng};
      let tween = gsap.to(pos, { lat: i.lat, lng: i.lng, duration: 10 + Math.random()*5, ease: "none", repeat: -1, onUpdate: () => tMarker.setLatLng([pos.lat, pos.lng]) });
      truckTweens.push(tween);
    }
  });
  setTimeout(() => dedicatedMapInstance.invalidateSize(), 100);
}

/* ==========================================================================
   14. MODALS & NEW SHARING / COMMENT ENGINE
   ========================================================================== */
async function openModal(id) {
  activeModalIssueId = id; 
  let db = await getDB(); 
  const iss = db.find(i => i.id === id); 
  if(!iss) return;
  
  const mTitle = document.getElementById('mod-title'); if(mTitle) mTitle.innerText = iss.title; 
  const mId = document.getElementById('mod-id'); if(mId) mId.innerText = iss.id; 
  const mTime = document.getElementById('mod-time'); if(mTime) mTime.innerText = new Date(iss.created).toLocaleDateString(); 
  const mCat = document.getElementById('mod-cat'); if(mCat) mCat.innerText = iss.category; 
  const mPrio = document.getElementById('mod-prio'); if(mPrio) mPrio.innerHTML = getBadgeHTML('priority', iss.priority); 
  const mStat = document.getElementById('mod-stat'); if(mStat) mStat.innerHTML = getBadgeHTML('status', iss.status);

  // --- MEDIA HANDLING: Single Image vs. Before/After Slider ---
  const singleImg = document.getElementById('mod-img');
  const sliderContainer = document.getElementById('mod-ba-slider');
  const beforeImg = document.getElementById('mod-img-before');
  const afterImg = document.getElementById('mod-img-after');


  let hasAfterImage = iss.after_img;

  if (iss.status === 'resolved' && hasAfterImage) {
      if(singleImg) singleImg.classList.add('hidden');
      if(sliderContainer) sliderContainer.classList.remove('hidden');
      
      if(beforeImg) beforeImg.src = iss.img || 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80';
      if(afterImg) afterImg.src = hasAfterImage;
      
      setTimeout(initBeforeAfterSlider, 50); 
  } else {
      if(sliderContainer) sliderContainer.classList.add('hidden');
      if(singleImg) {
          singleImg.classList.remove('hidden');
          singleImg.src = iss.img || 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80';
      }
  }

  // Trigger Civic Pressure Meter UI
  if (typeof updatePressureUI === "function") {
      updatePressureUI(iss.upvotes || 0, false);
  }

  const mDesc = document.getElementById('mod-desc'); if(mDesc) mDesc.innerText = iss.desc;
  
  let budgCol = iss.budget.includes('Funded') ? 'var(--success)' : (iss.budget.includes('Pending') ? 'var(--danger)' : 'var(--warning)');
  const mBud = document.getElementById('mod-budget-badge'); if(mBud) mBud.innerHTML = `<span style="background:transparent; border:1px solid ${budgCol}; color:${budgCol}; padding:4px 8px; border-radius:4px; font-size:0.75rem; font-weight:600;">${iss.budget}</span>`;
  const mSched = document.getElementById('mod-schedule'); if(mSched) mSched.innerText = "📅 Schedule: " + iss.schedule;
  
  const tempSec = document.getElementById('mod-temp-sec');
  if(tempSec) { if(iss.tempAction) { tempSec.innerHTML = `<div class="temp-action-banner"><span>${iss.tempAction}</span></div>`; } else { tempSec.innerHTML = ''; } }
  
  const mVol = document.getElementById('mod-vol-count'); if(mVol) mVol.innerText = iss.volunteers; 
  const mDept = document.getElementById('mod-dept'); if(mDept) mDept.innerText = iss.dept; 
  const mUpv = document.getElementById('mod-upv-cnt'); if(mUpv) mUpv.innerText = iss.upvotes;

  const mTimeLine = document.getElementById('mod-timeline');
  if(mTimeLine) {
    mTimeLine.innerHTML = iss.timeline.map((t, index) => {
      let liveClass = (index === iss.timeline.length - 1) ? 'live' : '';
      return `<div class="timeline-item ${t.type} ${liveClass}"><strong>${t.title}</strong><span class="timeline-date">${new Date(t.date).toLocaleDateString()}</span></div>`;
    }).join('');
  }

  if (typeof renderComments === "function") renderComments(iss);

  const citArea = document.getElementById('cit-action-area'); const btnEsc = document.getElementById('btn-escalate'); const btnRti = document.getElementById('btn-rti');
  if(citArea) citArea.classList.add('hidden'); if(btnEsc) btnEsc.classList.add('hidden'); if(btnRti) btnRti.classList.add('hidden');
  
  if(currentUser && currentUser.role === 'citizen') {
    if(citArea) citArea.classList.remove('hidden');
    if(iss.daysPending >= 7 || iss.upvotes >= 10) if(btnEsc) btnEsc.classList.remove('hidden');
    if(iss.daysPending >= 30) if(btnRti) btnRti.classList.remove('hidden');
  }

  const admArea = document.getElementById('admin-update-area');
  if(admArea) admArea.classList.toggle('hidden', !currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'gov' && currentUser.role !== 'super'));
  if(currentUser && (currentUser.role === 'admin' || currentUser.role === 'gov' || currentUser.role === 'super')) {
    const sStat = document.getElementById('admin-sel-stat'); if(sStat) sStat.value = iss.status;
    const sBud = document.getElementById('admin-sel-budget');
    if(sBud) { let matchingOption = Array.from(sBud.options).find(opt => opt.value === iss.budget); if(matchingOption) sBud.value = iss.budget; }
  }
  
  const mOverlay = document.getElementById('modal'); if(mOverlay) mOverlay.classList.add('open');
}
function closeModal() { const mOverlay = document.getElementById('modal'); if(mOverlay) mOverlay.classList.remove('open'); activeModalIssueId = null; }

async function shareIssue() {
  if (!activeModalIssueId) return;
  const url = window.location.href; 
  const text = `Check out this civic issue reported on CiviSync: Issue #${activeModalIssueId}. Let's get it fixed!`;
  
  if (navigator.share) {
    try {
      await navigator.share({ title: 'CiviSync Issue Tracking', text: text, url: url });
      showToast('Thanks for sharing!', 'success', '🔗');
    } catch (err) { console.log('User cancelled share', err); }
  } else {
    navigator.clipboard.writeText(text + "\n" + url);
    showToast('Link copied to clipboard!', 'primary', '📋');
  }
}

/* ==========================================================================
   ADVANCED COMMUNITY DISCUSSION & MEDIA UPLOAD ENGINE
   ========================================================================== */
let pendingCommentMedia = null;
let pendingCommentMediaType = null;

// 1. Handle File Selection (Images & Videos)
function handleCommentMedia(e) {
    const file = e.target.files[0];
    if (!file) return;

    // Optional: Size limit warning for videos (e.g., 5MB)
    if (file.size > 5 * 1024 * 1024) {
        return showToast("File too large. Please keep media under 5MB.", "warning", "⚠️");
    }

    const reader = new FileReader();
    reader.onload = function(event) {
        pendingCommentMedia = event.target.result;
        pendingCommentMediaType = file.type.startsWith('video/') ? 'video' : 'image';

        const previewBox = document.getElementById('comment-media-preview');
        previewBox.style.display = 'flex';
        previewBox.style.alignItems = 'center';
        previewBox.style.justifyContent = 'space-between';
        
        let mediaTag = pendingCommentMediaType === 'video' 
            ? `<video src="${pendingCommentMedia}" style="max-height: 100px; border-radius: 4px;" muted></video>`
            : `<img src="${pendingCommentMedia}" style="max-height: 100px; border-radius: 4px;">`;

        previewBox.innerHTML = `
            ${mediaTag}
            <button class="btn btn-outline text-xs" style="color: var(--danger); border-color: var(--danger); padding: 4px 8px;" onclick="clearCommentMedia()">✕ Remove</button>
        `;
    };
    reader.readAsDataURL(file);
}

// 2. Clear pending media
function clearCommentMedia() {
    pendingCommentMedia = null;
    pendingCommentMediaType = null;
    const previewBox = document.getElementById('comment-media-preview');
    previewBox.style.display = 'none';
    previewBox.innerHTML = '';
    document.getElementById('comment-media').value = '';
}

// 3. Render the Comments in the UI (UPGRADED WITH DELETE BUTTON)
function renderComments(issue) {
    const list = document.getElementById('mod-comments-list');
    if(!list) return;
    const comments = issue.comments || [];
    
    if(comments.length === 0) {
        list.innerHTML = '<p class="text-xs text-muted" style="text-align:center; padding: 1rem;">No comments yet. Be the first to start the discussion!</p>';
        return;
    }
    
    list.innerHTML = comments.map((c, index) => {
        let mediaHTML = '';
        if (c.media) {
            if (c.mediaType === 'video') {
                mediaHTML = `<video src="${c.media}" controls style="max-width: 100%; max-height: 250px; border-radius: 8px; margin-top: 10px; border: 1px solid var(--border); background: #000;"></video>`;
            } else {
                mediaHTML = `<img src="${c.media}" style="max-width: 100%; max-height: 250px; border-radius: 8px; margin-top: 10px; border: 1px solid var(--border); object-fit: cover;">`;
            }
        }
        
        // Check if this comment belongs to the current user
        const isMine = currentUser && c.email === currentUser.email;
        
        // Inject delete button only if it's their comment. 
        // We use the exact timestamp (c.time) as a unique ID to know which one to delete.
        const deleteBtnHTML = isMine 
            ? `<button class="delete-comment-btn" onclick="deleteComment('${issue.id}', '${c.time}', 'comment-box-${index}')" title="Delete Comment">🗑️</button>` 
            : '';
        
        return `
        <div id="comment-box-${index}" class="comment-bubble ${isMine ? 'my-comment' : ''}" style="display: flex; flex-direction: column;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px;">
                <div>
                    <strong>${c.name}</strong>
                    <span class="comment-time" style="margin-left: 8px;">${new Date(c.time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                </div>
                ${deleteBtnHTML}
            </div>
            <span style="line-height: 1.5;">${c.text}</span>
            ${mediaHTML}
        </div>
        `;
    }).join('');
    
    // Auto-scroll to the newest comment
    setTimeout(() => { list.scrollTop = list.scrollHeight; }, 100);
}

/* ==========================================================================
   🗑️ COMMENT DELETION ENGINE
   ========================================================================== */
async function deleteComment(issueId, commentTime, htmlElementId) {
    const commentEl = document.getElementById(htmlElementId);
    
    // 1. Smooth GSAP Animation Out
    if (typeof gsap !== 'undefined' && commentEl) {
        gsap.to(commentEl, { 
            opacity: 0, 
            scale: 0.8, 
            x: 50, 
            duration: 0.3, 
            ease: "power2.in" 
        });
    }

    try {
        let db = await getDB();
        let iss = db.find(i => i.id === issueId);
        if(!iss) return;

        // 2. Filter out the specific comment using its unique timestamp
        let updatedComments = iss.comments.filter(c => c.time !== commentTime);

        // 3. Push the updated array (minus the deleted comment) to Supabase
        await updateDB(issueId, { comments: updatedComments });

        // 4. Wait for animation to finish, then re-render the UI
        setTimeout(() => {
            renderComments({ ...iss, comments: updatedComments });
            showToast("Comment deleted securely.", "primary", "🗑️");
        }, 300); 
        
    } catch(e) {
        console.error("Deletion failed:", e);
        showToast("Failed to delete comment from database.", "danger");
        
        // If DB fails, re-render to bring the comment back to the UI
        if(activeModalIssueId === issueId) {
           let db = await getDB();
           let iss = db.find(i => i.id === issueId);
           renderComments(iss);
        }
    }
}

/* ==========================================================================
   🚨 AGGRESSIVE UI WARNING SYSTEM (NO BANNED_WORDS NEEDED)
   ========================================================================== */
function triggerHeavyWarning(title, message) {
    const modalBody = document.querySelector('.modal-body') || document.body;
    
    // 1. Violent Screen Shake
    modalBody.classList.add('screen-shake');
    setTimeout(() => modalBody.classList.remove('screen-shake'), 500);

    // 2. Full Screen Red Override
    const overlay = document.createElement('div');
    overlay.className = 'critical-warning-overlay';
    overlay.innerHTML = `
        <div class="warning-content">
            <div class="warning-icon">⚠️</div>
            <h2 style="color: white; font-size: 2.5rem; margin-bottom: 10px; font-weight: 900; letter-spacing: 2px;">${title}</h2>
            <p style="color: #fca5a5; font-size: 1.1rem; line-height: 1.5;">${message}</p>
        </div>
    `;
    document.body.appendChild(overlay);

    // 3. GSAP Glitch & Flash
    if (typeof gsap !== 'undefined') {
        gsap.fromTo(overlay, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(1.5)" });
        gsap.to(overlay, { backgroundColor: "rgba(220, 38, 38, 0.9)", duration: 0.1, yoyo: true, repeat: 3 });
        
        setTimeout(() => {
            gsap.to(overlay, { opacity: 0, duration: 0.4, onComplete: () => overlay.remove() });
        }, 4000);
    } else {
        setTimeout(() => overlay.remove(), 4000);
    }
}
/* ==========================================================================
   🛡️ UPGRADED MULTI-LINGUAL PROFANITY SCANNER (HINGLISH + CLOUD)
   ========================================================================== */
async function scanForAbuse(text) {
    const lowerText = text.toLowerCase().replace(/\s+/g, ''); // Removes spaces to catch "b h o s d i"

    // 1. LOCAL HINDI / HINGLISH DICTIONARY
    // This catches everything the English API misses. Add more variations here as needed.
    const desiSlang = [
        'bhosdi', 'bhosdike', 'madarchod', 'bhenchod', 'chutiya', 
        'gandu', 'gaandu', 'bhadwa', 'kamina', 'saala', 'kutta', 
        'harami', 'randi', 'lund', 'laude', 'mc', 'bc'
    ];

    // Check local dictionary first (Super fast)
    const containsDesiAbuse = desiSlang.some(word => lowerText.includes(word));

    if (containsDesiAbuse) {
        console.warn("🛑 Blocked by Local Hindi Filter");
        return true; // Immediately issue the strike
    }

    // 2. CLOUD API (For English & Standard Profanity)
    try {
        const response = await fetch(`https://www.purgomalum.com/service/containsprofanity?text=${encodeURIComponent(text)}`);
        const isProfane = await response.text();
        
        if (isProfane === 'true') {
            console.warn("🛑 Blocked by Cloud API");
            return true;
        }
        
        return false; // It's clean!
    } catch (error) {
        console.warn("Cloud moderation unreachable. Relying strictly on local filter.");
        // If the internet drops, we still block standard English words locally just in case
        const fallbackEnglish = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'slut'];
        return fallbackEnglish.some(word => lowerText.includes(word));
    }
}
// 4. Submit Comment to Supabase Database (WITH CLOUD MODERATION)
async function submitComment() {
    if(!currentUser) return showToast('Please login to comment.', 'warning', '🔒');
    if(!activeModalIssueId) return;

    const input = document.getElementById('mod-comment-input');
    const rawText = input.value.trim();

    // Ensure strikes property exists locally
    if (typeof currentUser.strikes === 'undefined') currentUser.strikes = 0;

    // --- CHECK 1: IS USER ALREADY BANNED? ---
    if (currentUser.strikes >= 3) {
        input.value = '';
        input.placeholder = "🚫 ACCOUNT RESTRICTED DUE TO POLICY VIOLATIONS.";
        input.disabled = true;
        triggerHeavyWarning("ACCESS DENIED", "Your commenting privileges have been permanently revoked due to repeated community guideline violations.");
        return;
    }

    if(!rawText && !pendingCommentMedia) return showToast('Please enter text or attach media.', 'warning');

    // Show loading spinner while the Cloud API analyzes the text
    showLoader();

    // --- CHECK 2: CLOUD PROFANITY FILTER ---
    const containsAbuse = await scanForAbuse(rawText);
    
    if (containsAbuse) {
        hideLoader(); // Stop spinner
        currentUser.strikes += 1;
        
        // Sync Strike to Local Storage
        sessionStorage.setItem('civisync_user', JSON.stringify(currentUser));
        
        // Sync Strike to Supabase Database
        if(supabaseClient) {
            await supabaseClient.from('app_users').update({ strikes: currentUser.strikes }).eq('email', currentUser.email);
        }

        input.value = ''; // Nuke the bad input
        
        if (currentUser.strikes >= 3) {
            input.disabled = true;
            input.placeholder = "🚫 ACCOUNT RESTRICTED DUE TO POLICY VIOLATIONS.";
            triggerHeavyWarning("ACCOUNT BANNED", "3rd Strike Issued. You have repeatedly used abusive language. Your commenting privileges are now permanently revoked across the network.");
        } else {
            triggerHeavyWarning("VIOLATION DETECTED", `Abusive language blocked. This is Strike ${currentUser.strikes} of 3. Continued violations will result in a permanent account ban.`);
        }
        return; // Halt submission so it doesn't save to the database
    }

    try {
        let db = await getDB();
        let iss = db.find(i => i.id === activeModalIssueId);
        if(!iss) throw new Error("Issue not found in database.");

        // --- CHECK 3: COMMENT LIMIT CHOKE (Max 10 per user per issue) ---
        const myComments = (iss.comments || []).filter(c => c.email === currentUser.email);
        if(myComments.length >= 10) {
            hideLoader();
            return showToast("Comment limit reached. You can only post 10 comments per issue to prevent spam.", "warning", "🛑");
        }

        const now = new Date();
        const newComment = { 
            name: currentUser.name, 
            email: currentUser.email, 
            text: rawText, 
            media: pendingCommentMedia,
            mediaType: pendingCommentMediaType,
            time: now.toISOString() 
        };
        
        let updatedComments = iss.comments ? [...iss.comments, newComment] : [newComment];

        // Push update to Supabase
        await updateDB(activeModalIssueId, { comments: updatedComments });
        
        if (typeof logAudit === 'function') {
            await logAudit('COMMENT_POSTED', `Posted a comment on Issue ${activeModalIssueId}.`);
        }

        // Re-render UI instantly
        renderComments({ ...iss, comments: updatedComments });

        // Cleanup inputs
        input.value = '';
        clearCommentMedia();
        showToast('Comment posted securely!', 'success', '💬');

    } catch (err) {
        console.error(err);
        showToast('Failed to post comment to database.', 'danger');
    } finally {
        hideLoader();
    }
}

/* --- ACTIONS --- */
function openNGOForm(id) {
  if(!currentUser || currentUser.role !== 'citizen') return showToast("Please login to volunteer or adopt.", "warning", "🔒");
  if(id) activeModalIssueId = id; document.getElementById('ngo-modal').classList.add('open');
}
function closeNGOForm() { document.getElementById('ngo-modal').classList.remove('open'); }

async function submitNGOForm(e) {
  e.preventDefault(); 
  
  const ngoName = document.getElementById('ngo-name').value;
  const ngoEmail = document.getElementById('ngo-email').value;
  const ngoResource = document.getElementById('ngo-resource').value;
  const ngoMsg = document.getElementById('ngo-msg').value;

  closeNGOForm(); 
  showToast(`Encrypting Proposal & Saving to Database...`, 'primary', '⏳'); 
  showLoader();

  try {
    if(!supabaseClient) throw new Error("Database not connected.");

    const pledgeData = {
      issue_id: activeModalIssueId,
      ngo_name: ngoName,
      contact_email: ngoEmail,
      resource_pledged: ngoResource,
      message: ngoMsg,
      user_email: currentUser ? currentUser.email : 'unknown',
      created_at: new Date().toISOString(),
      status: 'Pending Review' 
    };

    const { error: pledgeError } = await supabaseClient.from('ngo_pledges').insert([pledgeData]);
    
    if (pledgeError) {
      console.error("Supabase Pledge Error:", pledgeError);
      throw new Error(pledgeError.message);
    }

    let db = await getDB(); 
    const iss = db.find(i => i.id === activeModalIssueId); 
    
    if (iss) {
        await updateDB(activeModalIssueId, { volunteers: (iss.volunteers || 0) + 1 });
    }
    
    await updateUserStats(50, 0, 1, `Pledged ${ngoResource} for Issue ${activeModalIssueId}`);
    await logAudit('NGO_PLEDGE', `${ngoName} pledged ${ngoResource} for Issue ${activeModalIssueId}.`);
    
    dispatchEmail(currentUser.email, currentUser.name, "NGO Proposal Logged", `Your official pledge for Issue ${activeModalIssueId} has been securely stored in the municipal database. You earned 50 Points!`);
    
    showToast(`Success! Proposal securely logged in the Government DB.`, 'success', '✅');
    
    const volEl = document.getElementById('mod-vol-count'); 
    if (volEl && iss) volEl.innerText = (iss.volunteers || 0) + 1;
    
    await reRenderAllActive();
    
    e.target.reset();

  } catch (err) {
    alert("System Error saving pledge: " + err.message);
    showToast('Failed to process pledge.', 'danger', '❌');
  } finally {
    hideLoader();
  }
}
/* Add this constant at the top of your JS with the other variables */
// const MAX_PRESSURE_UPVOTES = 50; 

/* 1. Add this standalone UI updater function */
function updatePressureUI(upvotes, animate = false) {
    const fill = document.getElementById('pressure-fill');
    const pctText = document.getElementById('pressure-percentage');
    if(!fill || !pctText) return;

    // Calculate percentage, capped at 100
    let percentage = Math.min((upvotes / MAX_PRESSURE_UPVOTES) * 100, 100);
    
    // GSAP Number Counter Animation
    if(animate && typeof gsap !== 'undefined') {
        gsap.to(pctText, {
            innerHTML: percentage,
            duration: 1.5,
            ease: "power3.out",
            snap: { innerHTML: 1 }, // Snaps to whole numbers
        });
    } else {
        pctText.innerHTML = Math.round(percentage);
    }

    // Smooth CSS width update
    fill.style.width = percentage + '%';

    // Visual state changes based on pressure level
    if (percentage >= 100) {
        fill.classList.add('critical');
        // Shake the whole modal body lightly
        const modalBody = document.querySelector('.modal-body');
        modalBody.classList.add('pressure-max-shake');
        setTimeout(() => modalBody.classList.remove('pressure-max-shake'), 500);
    } else if (percentage >= 75) {
        fill.style.boxShadow = '0 0 12px var(--warning)';
        fill.classList.remove('critical');
    } else {
        fill.style.boxShadow = 'none';
        fill.classList.remove('critical');
    }
}

/* ==========================================================================
   SMART UPVOTE ENGINE: 24-HOUR RATE LIMITING
   ========================================================================== */
async function upvoteIssue() {
    // 1. Ensure the user is logged in as a citizen
    if(!currentUser || currentUser.role !== 'citizen') return showToast("Citizen login required.", "warning", "🔒");
    if(!activeModalIssueId) return;

    // 2. Create a unique memory key for this specific user AND this specific issue
    const cooldownKey = `upvote_${currentUser.email}_${activeModalIssueId}`;
    const lastVoteTime = localStorage.getItem(cooldownKey);
    const now = Date.now();
    const cooldownPeriod = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

    // 3. Check if they are still in the 24-hour penalty box
    if (lastVoteTime) {
        const timePassed = now - parseInt(lastVoteTime);
        if (timePassed < cooldownPeriod) {
            // Calculate how many hours are remaining
            const hoursLeft = Math.ceil((cooldownPeriod - timePassed) / (1000 * 60 * 60));
            
            // UI Feedback: Vigorously shake the upvote button to indicate rejection
            const upvoteBtn = document.getElementById('mod-upvote');
            if(upvoteBtn && typeof gsap !== 'undefined') {
                gsap.to(upvoteBtn, { x: 10, duration: 0.05, yoyo: true, repeat: 5 });
            }
            
            return showToast(`Cooldown Active! You can upvote this again in ${hoursLeft} hours.`, "warning", "⏳");
        }
    }

    // 4. If 24 hours have passed (or it's their first time), proceed with the upvote
    let db = await getDB(); 
    const iss = db.find(i => i.id === activeModalIssueId);
    
    if(iss) {
        // Prevent exceeding the maximum pressure cap
        if(iss.upvotes >= MAX_PRESSURE_UPVOTES) return showToast("Pressure is already at maximum!", "primary");

        const newUpvotes = (iss.upvotes || 0) + 1;
        
        // Push the new upvote count to Supabase
        await updateDB(activeModalIssueId, { upvotes: newUpvotes });
        if (typeof logAudit === 'function') {
            await logAudit('UPVOTE', `Upvoted Issue ${activeModalIssueId}.`);
        }
        
        // 5. LOCK THE VOTE in the browser's memory for the next 24 hours
        localStorage.setItem(cooldownKey, now.toString());

        // Update the UI dynamically
        const upv = document.getElementById('mod-upv-cnt'); 
        if(upv) upv.innerText = newUpvotes; 
        
        if (typeof updatePressureUI === 'function') {
            updatePressureUI(newUpvotes, true);
        }
        
        // Check for Auto-Escalation triggers
        if (newUpvotes === MAX_PRESSURE_UPVOTES) {
            showToast("MAX PRESSURE ACHIEVED! Auto-escalating...", "danger", "🚨");
            setTimeout(() => { if (typeof manualEscalate === 'function') manualEscalate(); }, 1500);
        } else {
            showToast("Civic Pressure increased!", "success", "🔥");
        }

        // Refresh grids in the background
        if (typeof runAutoEscalationEngine === 'function') await runAutoEscalationEngine(); 
        if (typeof reRenderAllActive === 'function') await reRenderAllActive();
    }
}
async function manualEscalate() {
  showLoader(); 
  try {
      let db = await getDB(); const iss = db.find(i => i.id === activeModalIssueId);
      if(!iss) return;
      let newTimeline = iss.timeline ? [...iss.timeline, {title: 'Citizen Triggered Manual Escalation', date: new Date().toISOString(), type:'escalated'}] : [];
      await updateDB(activeModalIssueId, { timeline: newTimeline, escalationLevel: Math.max(iss.escalationLevel || 0, 1) });
      await logAudit('ESCALATE_MANUAL', `Manually escalated Issue ${activeModalIssueId}.`);
      dispatchEmail(currentUser.email, currentUser.name, "Escalation Request Received", `Your request to escalate Issue ${activeModalIssueId} has been sent to the Ward Officer.`);
      showToast('Escalation Request emailed to Ward Officer.', 'success', '📧');
      closeModal(); await runAutoEscalationEngine(); await renderTrack();
  } finally {
      hideLoader(); 
  }
}

async function adminSaveStatus() {
  showLoader(); 
  try {
      const sStat = document.getElementById('admin-sel-stat'); 
      const sBud = document.getElementById('admin-sel-budget');
      if(!sStat) return;
      
      const s = sStat.value; 
      const b = sBud ? sBud.value : 'Funded';
      let db = await getDB(); 
      const iss = db.find(i => i.id === activeModalIssueId);
      
      if(!iss) return;
      
      const isNewlyResolved = (s === 'resolved' && iss.status !== 'resolved');

      // 🔥 STRICT VALIDATION: Force upload if marking as resolved
      if (s === 'resolved' && !pendingAfterImageBase64 && !iss.after_img) {
          hideLoader();
          return showToast("An official 'After' photo is required to mark an issue as Resolved.", "danger", "📸");
      }

      let newTimeline = iss.timeline ? [...iss.timeline, {title: `Status updated to: ${s.toUpperCase()}`, date: new Date().toISOString(), type:'active'}] : [];
      
      // Build the update payload
      let updatePayload = { status: s, budget: b, timeline: newTimeline };
      
      // If a new after image was uploaded, attach it to the payload
      if (s === 'resolved' && pendingAfterImageBase64) {
          updatePayload.after_img = pendingAfterImageBase64;
      }

      // Push to database
      await updateDB(activeModalIssueId, updatePayload);
      await logAudit('STATUS_CHANGE', `Changed Issue ${activeModalIssueId} status to ${s}.`);
      
      if (isNewlyResolved) {
          // 🔥 FIX: Removed the 'currentUser' fallback. Now it ONLY looks for the citizen's email!
          const targetEmail = iss.reporter_email; 
          const targetName = iss.reporter_name || "Citizen";
          
          if (targetEmail) {
             dispatchEmail(
                targetEmail, 
                targetName, 
                "Issue Resolved! 🎉", 
                `Great news! Your reported issue "${iss.title}" (ID: ${iss.id}) has been fully resolved by the municipal authorities. Thank you for using CiviSync to keep our city safe and running smoothly!`
             );
          } else {
             console.log("No citizen email attached to this issue. Resolution email skipped.");
          }
      }

      // Reset the upload zone for the next time the modal opens
      pendingAfterImageBase64 = null;
      const preview = document.getElementById('admin-after-preview');
      if (preview) preview.style.display = 'none';

      showToast(`Updates successfully saved. Audit trail secured.`, 'success', '✅');
      closeModal(); 
      await reRenderAllActive();
  } catch (err) {
      console.error(err);
      showToast(`Error saving updates.`, 'danger', '❌');
  } finally {
      hideLoader();
  }
}// Check if issue is resolved AND has an 'after' image
  // (Note: For demo purposes, if it's resolved, we'll force a dummy "after" image to show the feature)
  // let hasAfterImage = iss.status === 'resolved' ? 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=600&q=80' : iss.after_img;
/* ==========================================================================
   15. ADMIN, NGO, BUDGET & NEW HEATMAP PANELS
   ========================================================================== */
/* ==========================================================================
   📄 HIGH-END PDF GENERATION ENGINE
   ========================================================================== */

/* ==========================================================================
   📄 HIGH-END PDF GENERATION ENGINE (FIXED)
   ========================================================================== */

async function generatePDFReport() {
  const db = await getDB();
  const element = document.getElementById('pdf-content');
  const tbody = document.getElementById('pdf-table-body');
  if(!element || !tbody) return; 

  // 🔥 FIX: Make it visible so Chart.js and the PDF engine can actually "see" it
  element.style.display = 'block';

  // 1. Populate Data
  document.getElementById('pdf-date').innerText = new Date().toLocaleString();
  const highPriority = db.filter(i => i.priority === 'high' && i.status !== 'resolved');
  const budgetDelayed = db.filter(i => i.budget.includes('Pending') && i.status !== 'resolved');
  
  document.getElementById('pdf-stat-hp').innerText = highPriority.length;
  document.getElementById('pdf-stat-bd').innerText = budgetDelayed.length;

  tbody.innerHTML = db.filter(i => i.status !== 'resolved').slice(0, 10).map(i => `
    <tr style="border-bottom: 1px solid #e2e8f0;">
      <td style="padding: 10px; font-family: monospace; font-weight: bold;">${i.id}</td>
      <td style="padding: 10px;">${i.category}</td>
      <td style="padding: 10px;">${i.dept}</td>
      <td style="padding: 10px; color: ${i.budget.includes('Pending') ? '#ef4444' : '#10b981'}; font-weight: bold;">${i.budget}</td>
    </tr>
  `).join('');

  // 2. Generate Chart.js Graph inside the PDF div
  const ctx = document.getElementById('pdf-chart-canvas').getContext('2d');
  const depts = ['Public Works', 'Water Department', 'Electrical', 'Sanitation'];
  const deptData = depts.map(d => db.filter(i => i.dept === d && i.status !== 'resolved').length);
  
  // Destroy old chart if it exists so they don't overlap
  if(window.pdfChartInstance) window.pdfChartInstance.destroy();
  
  window.pdfChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: depts,
      datasets: [{ label: 'Pending Issues', data: deptData, backgroundColor: '#3b82f6' }]
    },
    options: { animation: false, responsive: true, maintainAspectRatio: false } 
  });

  // 3. Render PDF
  showLoader();
  const opt = { 
    margin: 0, 
    filename: 'CiviSync_Executive_Report.pdf', 
    image: { type: 'jpeg', quality: 1 }, 
    html2canvas: { scale: 2, useCORS: true }, 
    jsPDF: { unit: 'px', format: [800, 1130], orientation: 'portrait' } 
  };

  html2pdf().set(opt).from(element).save().then(() => {
    // 🔥 FIX: Hide it again after the download triggers
    element.style.display = 'none';
    hideLoader();
    showToast('Executive Report Downloaded.', 'success', '📄');
  });
}

async function generateDigitalNotice(id) {
  const db = await getDB(); const iss = db.find(i => i.id === id);
  if(!iss) return;
  
  document.getElementById('notice-date').innerText = new Date().toLocaleDateString(); 
  document.getElementById('notice-dept').innerText = iss.dept; 
  document.getElementById('notice-id').innerText = iss.id; 
  document.getElementById('notice-id-2').innerText = iss.id; 
  document.getElementById('notice-title').innerText = iss.title;
  
  const el = document.getElementById('notice-pdf-content'); 
  if(!el) return;
  
  // 🔥 FIX: Show for rendering
  el.style.display = 'block';
  showLoader();
  
  const opt = { margin: 0, filename: `Showcause_Notice_${id}.pdf`, image: { type: 'jpeg', quality: 1 }, html2canvas: { scale: 2 }, jsPDF: { unit: 'px', format: [800, 1130], orientation: 'portrait' } };
  html2pdf().set(opt).from(el).save().then(() => { 
    el.style.display = 'none'; // 🔥 FIX: Hide after rendering
    hideLoader(); 
    showToast('Official Showcause Notice generated.', 'success', '⚖️'); 
  });
}

async function generateRTIDraft() {
  const db = await getDB(); const iss = db.find(i => i.id === activeModalIssueId);
  if(!iss) return;
  
  document.getElementById('rti-date').innerText = new Date().toLocaleDateString(); 
  document.getElementById('rti-id').innerText = iss.id; 
  document.getElementById('rti-id-2').innerText = iss.id; 
  document.getElementById('rti-title').innerText = iss.title;
  document.getElementById('rti-applicant-name').innerText = currentUser ? currentUser.name : 'Concerned Citizen';
  document.getElementById('rti-city').innerText = 'Phagwara'; 
  
  const el = document.getElementById('rti-pdf-content'); 
  if(!el) return;
  
  // 🔥 FIX: Show for rendering
  el.style.display = 'block';
  showLoader();
  
  const opt = { margin: 0, filename: `RTI_Application_${iss.id}.pdf`, image: { type: 'jpeg', quality: 1 }, html2canvas: { scale: 2 }, jsPDF: { unit: 'px', format: [800, 1130], orientation: 'portrait' } };
  html2pdf().set(opt).from(el).save().then(() => {
    el.style.display = 'none'; // 🔥 FIX: Hide after rendering
    hideLoader();
    showToast('Legal RTI Draft generated.', 'success', '📄');
  });
}
async function renderAdmin() {
  const db = await getDB(); 
  const total = db.length; 
  const pending = db.filter(i=>i.status==='pending').length; 
  const delayed = db.filter(i=>i.budget && i.budget.includes('Pending') && i.status !== 'resolved').length; 
  const resolved = db.filter(i=>i.status==='resolved').length;
  
  const topStats = document.getElementById('admin-stats-top');
  if(topStats) topStats.innerHTML = `<div class="admin-stat-card"><p class="text-xs text-muted">Total Issues</p><div style="display:flex; justify-content:space-between; align-items:flex-end;"><h2 style="font-size:2.5rem; line-height:1;">${total}</h2><div class="icon-circle" style="background:var(--primary-light); color:var(--primary); width:30px; height:30px; font-size:0.9rem;">i</div></div></div><div class="admin-stat-card"><p class="text-xs text-muted">Pending Fixes</p><div style="display:flex; justify-content:space-between; align-items:flex-end;"><h2 style="font-size:2.5rem; line-height:1;">${pending}</h2><div class="icon-circle" style="background:var(--warning-bg); color:var(--warning); width:30px; height:30px; font-size:0.9rem;">🕒</div></div></div><div class="admin-stat-card"><p class="text-xs text-muted">Budget Delayed</p><div style="display:flex; justify-content:space-between; align-items:flex-end;"><h2 style="font-size:2.5rem; line-height:1; color:var(--danger);">${delayed}</h2><div class="icon-circle" style="background:var(--danger-bg); color:var(--danger); width:30px; height:30px; font-size:0.9rem;">⚠️</div></div></div><div class="admin-stat-card"><p class="text-xs text-muted">Resolved</p><div style="display:flex; justify-content:space-between; align-items:flex-end;"><h2 style="font-size:2.5rem; line-height:1;">${resolved}</h2><div class="icon-circle" style="background:var(--success-bg); color:var(--success); width:30px; height:30px; font-size:0.9rem;">✅</div></div></div>`;
  
  const hpList = db.filter(i => i.priority === 'high' && i.status !== 'resolved'); 
  const hpBdg = document.getElementById('hp-count-badge'); if(hpBdg) hpBdg.innerText = `${hpList.length} Active`;
  const aHpList = document.getElementById('admin-hp-list');
  if(aHpList) aHpList.innerHTML = hpList.map(i => `<div class="hp-issue-item" onclick="openModal('${i.id}')"><div><div class="font-semibold text-sm text-primary"><span style="color:var(--danger); margin-right:0.5rem;">!</span>${i.title}</div><div class="text-xs text-muted mt-1" style="margin-left: 1.2rem;">${i.budget && i.budget.includes('Pending') ? '⚠️ Budget Hold' : '📍 ' + i.location}</div></div>${getBadgeHTML('status', i.status)}</div>`).join('');
  
  const admProg = document.getElementById('admin-dept-progress');
  if(admProg) admProg.innerHTML = ['Public Works', 'Water Department', 'Electrical', 'Sanitation', 'Traffic'].map(d => { const t = db.filter(i => i.dept === d).length; const r = db.filter(i => i.dept === d && i.status === 'resolved').length; const p = t === 0 ? 0 : (r/t)*100; return `<div class="progress-wrapper"><div class="progress-info"><span>${d}</span><span>${r}/${t} resolved</span></div><div class="progress-track"><div class="progress-bar" style="width:${p}%;"></div></div></div>`; }).join('');
  
  const admTab = document.getElementById('admin-table-body');
  if(admTab) admTab.innerHTML = db.map(i => `<tr><td><span class="table-id">${i.id}</span></td><td class="font-medium">${i.title}</td><td>${i.budget && i.budget.includes('Pending') ? `<span style="color:var(--danger); font-weight:600;">${i.budget}</span>` : (i.budget || 'Funded')}</td><td>${getBadgeHTML('status', i.status)}</td><td><button type="button" class="btn btn-outline text-xs" style="position:relative; z-index:20; cursor:pointer;" onclick="openModal('${i.id}'); event.stopPropagation();">View / Manage</button></td></tr>`).join('');

  const ngoTbody = document.getElementById('admin-ngo-table-body');
  if (ngoTbody) {
    try {
      if (!supabaseClient) throw new Error("No DB");
      
      const { data: pledges, error } = await supabaseClient
        .from('ngo_pledges')
        .select('*')
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      
      if (!pledges || pledges.length === 0) {
         ngoTbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted" style="padding: 1.5rem;">No pending community pledges at this time.</td></tr>';
      } else {
         ngoTbody.innerHTML = pledges.map(p => `
           <tr>
             <td><span class="table-id">${p.issue_id}</span></td>
             <td class="font-medium">${p.ngo_name}</td>
             <td><span class="badge badge-outline">${p.resource_pledged}</span></td>
             <td class="text-xs text-muted" style="max-width: 250px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${p.message}">${p.message}</td>
             <td><span class="badge badge-pending">${p.status || 'Pending Review'}</span></td>
           </tr>
         `).join('');
      }
    } catch(e) {
      console.warn("Failed to fetch NGO pledges. Loading fallback data for demo.");
      
      const fallbackPledges = [
        { issue_id: "ISS-DEMO-1", ngo_name: "Green Earth Org", resource_pledged: "Financial Donation", message: "We can cover 50% of the pipe repair cost.", status: "Pending Review" },
        { issue_id: "ISS-DEMO-2", ngo_name: "Local Rotary Club", resource_pledged: "Volunteer Manpower", message: "We have 15 volunteers ready for the cleanup.", status: "Approved" }
      ];
      
      ngoTbody.innerHTML = fallbackPledges.map(p => `
           <tr>
             <td><span class="table-id">${p.issue_id}</span></td>
             <td class="font-medium">${p.ngo_name}</td>
             <td><span class="badge badge-outline">${p.resource_pledged}</span></td>
             <td class="text-xs text-muted" style="max-width: 250px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${p.message}">${p.message}</td>
             <td><span class="badge ${p.status === 'Approved' ? 'badge-low' : 'badge-pending'}">${p.status}</span></td>
           </tr>
         `).join('');
    }
  }
  await renderAdminBugs();
}

/* --- ADMIN HEATMAP INITIALIZER --- */
async function initAdminHeatmap() {
  // 🔥 FIX 1: Look for the correct HTML ID ('analytics-heatmap' instead of 'admin-heatmap')
  const mapEl = document.getElementById('analytics-heatmap');
  if(!mapEl) return;
  
  if(!heatmapInstance) {
    // 🔥 FIX 2: Mount the Leaflet map to the correct ID
    heatmapInstance = L.map('analytics-heatmap').setView([31.634, 74.872], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(heatmapInstance);
  }

  let db = await getDB();
  let heatData = db.filter(i => i.lat && i.lng).map(i => [
    i.lat, i.lng, i.priority === 'high' ? 1.0 : (i.priority === 'medium' ? 0.6 : 0.3) 
  ]);

  heatmapInstance.eachLayer(layer => { if (!layer._url) heatmapInstance.removeLayer(layer); });

  if(heatData.length > 0 && typeof L.heatLayer !== 'undefined') {
    L.heatLayer(heatData, {
        radius: 25, blur: 15, maxZoom: 15,
        gradient: {0.4: 'blue', 0.6: 'cyan', 0.7: 'lime', 0.8: 'yellow', 1.0: 'red'}
    }).addTo(heatmapInstance);
  }
  
  // Give the container a split second to render before sizing the map
  setTimeout(() => heatmapInstance.invalidateSize(), 200);
}
async function renderAnalytics() {
  const db = await getDB(); const total = db.length || 1; const pen = db.filter(i => i.status === 'pending').length; const prog = db.filter(i => i.status === 'in progress').length; const res = db.filter(i => i.status === 'resolved').length; const hi = db.filter(i => i.priority === 'high').length; const med = db.filter(i => i.priority === 'medium').length; const low = db.filter(i => i.priority === 'low').length;
  
  const aRate = document.getElementById('an-rate'); if(aRate) aRate.innerText = `${Math.round((res/total)*100)}%`; 
  const aHp = document.getElementById('an-hp'); if(aHp) aHp.innerText = hi;
  
  const chStat = document.getElementById('chart-status');
  if(chStat) { if(charts.status) charts.status.destroy(); charts.status = new Chart(chStat, { type: 'doughnut', data: { labels: ['Pending', 'In Progress', 'Resolved'], datasets: [{ data: [pen, prog, res], backgroundColor: ['#f59e0b', '#3b82f6', '#10b981'] }] }, options: { responsive: true, maintainAspectRatio: false } }); }

  const chPrio = document.getElementById('chart-priority');
  if(chPrio) { if(charts.priority) charts.priority.destroy(); charts.priority = new Chart(chPrio, { type: 'pie', data: { labels: ['High', 'Medium', 'Low'], datasets: [{ data: [hi, med, low], backgroundColor: ['#ef4444', '#f59e0b', '#10b981'] }] }, options: { responsive: true, maintainAspectRatio: false } }); }

  const cats = ['Pothole', 'Water Leak', 'Electrical', 'Garbage', 'Drainage', 'Traffic']; const catData = cats.map(c => db.filter(i => i.category === c).length);
  const chCat = document.getElementById('chart-categories');
  if(chCat) { if(charts.categories) charts.categories.destroy(); charts.categories = new Chart(chCat, { type: 'bar', data: { labels: cats, datasets: [{ label: 'Number of Issues', data: catData, backgroundColor: '#3b82f6', borderRadius: 4 }] }, options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } } }); }

  const chTrend = document.getElementById('chart-trend');
  if(chTrend) {
    if(charts.trend) charts.trend.destroy();
    charts.trend = new Chart(chTrend, { type: 'line', data: { labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], datasets: [{ label: 'Issues Resolved', data: [12, 19, 15, 25, 22, 30, res], borderColor: '#10b981', tension: 0.4, fill: true, backgroundColor: 'rgba(16, 185, 129, 0.1)' }] }, options: { responsive: true, maintainAspectRatio: false } });
  }

  await initAdminHeatmap();
  initAnalyticsGlobe();
}

async function renderPointsHistory() {
  const list = document.getElementById('points-history-list');
  if(!list || !currentUser || !supabaseClient) return;
  const { data, error } = await supabaseClient.from('points_history').select('*').eq('user_email', currentUser.email).order('created_at', {ascending: false});
  if(error || !data || data.length === 0) { list.innerHTML = '<p class="text-muted">No points history yet.</p>'; return; }
  
  list.innerHTML = data.map(d => `
    <div style="display:flex; justify-content:space-between; padding: 10px; background:var(--bg-surface); border:1px solid var(--border); border-radius:4px; margin-bottom: 0.5rem;">
      <div><strong>${d.action}</strong><br><span class="text-xs text-muted">${new Date(d.created_at).toLocaleDateString()}</span></div>
      <strong style="color:${d.points_change > 0 ? 'var(--success)' : 'var(--danger)'};">${d.points_change > 0 ? '+' : ''}${d.points_change} pts</strong>
    </div>
  `).join('');
  const mPts = document.getElementById('manage-pts'); if(mPts) mPts.innerText = currentUser.points;
}

async function redeemReward(cost, rewardName) {
  if(!currentUser || currentUser.points < cost) return showToast("Not enough points!", "warning", "⚠️");
  await updateUserStats(-cost, 0, 0, rewardName);
  await renderPointsHistory();
}

async function renderNgo() {
  let db = await getDB(); const unfunded = db.filter(i => i.budget && i.budget.includes('Pending') && i.status !== 'resolved'); 
  const cont = document.getElementById('ngo-issue-list'); if(!cont) return;
  if(unfunded.length === 0) { cont.innerHTML = '<p class="text-muted" style="grid-column: 1/-1; text-align:center;">No unfunded issues right now!</p>'; return; }
  cont.innerHTML = unfunded.map(i => `
    <div class="issue-card-clean" style="border-color: var(--purple);">
      <div class="issue-img-wrapper"><img src="${i.img}" onerror="this.src='https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80'"></div>
      <div class="issue-card-content">
        <div style="display:flex; justify-content:space-between; margin-bottom:0.5rem;"><span class="text-xs text-muted">${i.id}</span><span class="badge badge-high">Unfunded</span></div>
        <h3 style="font-size:1.05rem; margin-bottom:0.5rem;">${i.title}</h3><p class="text-xs text-muted mb-2">📍 ${i.location}</p>
        <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border); padding-top:0.75rem; margin-top:auto;"><span class="text-xs text-purple font-medium">👥 ${i.volunteers} Volunteers</span><button class="btn text-xs" style="background:var(--purple); color:white; border-radius:50px;" onclick="openNGOForm('${i.id}')">View</button></div>
      </div>
    </div>`).join('');
}

async function renderBudget() {
  let db = await getDB(); const pending = db.filter(i => i.budget && i.budget.includes('Pending') && i.status !== 'resolved'); 
  const tbody = document.getElementById('budget-approval-table'); if(!tbody) return;
  if(pending.length === 0) { tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted" style="padding: 2rem;">All issues funded.</td></tr>'; return; }
  tbody.innerHTML = pending.map(i => `<tr><td><span class="table-id">${i.id}</span></td><td><div class="font-medium">${i.title}</div><div class="text-xs text-muted">📍 ${i.location}</div></td><td><span class="badge badge-outline">${i.dept}</span></td><td class="font-medium" style="color:var(--danger);">₹${i.priority === 'high' ? '75,000' : '25,000'}</td><td><button type="button" class="btn btn-success text-xs" style="border-radius:50px;" onclick="allocateFunds('${i.id}')">Approve Funds</button></td></tr>`).join('');
}

async function allocateFunds(id) {
  showLoader(); 
  try {
      let db = await getDB(); const iss = db.find(i => i.id === id);
      if(!iss) return;
      let newTimeline = iss.timeline ? [...iss.timeline, {title: 'Funds Approved', date: new Date().toISOString(), type:'active'}] : [];
      await updateDB(id, { budget: 'Funded', status: 'in progress', timeline: newTimeline });
      await logAudit('FUNDS_ALLOCATED', `Approved budget for Issue ${id}.`);
      showToast(`Funding approved!`, 'success', '💰'); await reRenderAllActive();
  } finally {
      hideLoader();
  }
}

async function renderGov() {
  let db = await getDB();
  animateCounter('gov-l1', db.filter(i=>i.escalationLevel===1).length);
  animateCounter('gov-l2', db.filter(i=>i.escalationLevel===2).length);
  animateCounter('gov-l3', db.filter(i=>i.escalationLevel===3).length);
  const list = document.getElementById('gov-issue-list'); if(!list) return;
  const escalations = db.filter(i=>i.escalationLevel > 0 && i.status !== 'resolved').sort((a,b)=>b.escalationLevel - a.escalationLevel);
  if(escalations.length === 0) { list.innerHTML = `<p style="color:white;">No active escalations.</p>`; return; }
  list.innerHTML = escalations.map(i => `
    <div class="gov-issue-card">
      <div>
        <div style="display:flex; gap: 0.5rem; align-items:center; margin-bottom: 0.5rem;"><span class="badge badge-high" style="background:#ea580c; color:white;">LEVEL ${i.escalationLevel}</span><span class="text-xs" style="color:#94a3b8;">Pending: ${i.daysPending} Days</span></div>
        <h3 style="font-size:1.15rem; margin-bottom:0.25rem;">${i.title}</h3>
        <p class="text-sm" style="color:#94a3b8;">Dept: <strong>${i.dept}</strong> | Upvotes: ${i.upvotes}</p>
      </div>
      <div style="display:flex; gap: 0.5rem;"><button class="btn" style="background:#334155; color: white;" onclick="openModal('${i.id}')">View</button><button class="btn" style="background: #ea580c; color: white;" onclick="generateDigitalNotice('${i.id}')">Issue Notice</button></div>
    </div>`).join('');
}

async function renderTransparency() {
  let db = await getDB(); const list = document.getElementById('transparency-list'); if(!list) return;
  const esc = db.filter(i=>i.escalationLevel > 0 && i.status !== 'resolved').sort((a,b)=>b.daysPending - a.daysPending);
  if(esc.length === 0) { list.innerHTML = `<p class="text-muted" style="padding:1rem;">No issues are currently pending beyond SLA.</p>`; return;}
  list.innerHTML = esc.map(i => `<div style="padding:1rem; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center;"><span><strong style="color:var(--text-primary);">${i.title}</strong><br><span class="text-xs text-muted">Assigned: ${i.dept}</span></span> <span class="badge badge-high" style="font-size:0.85rem;">Delayed ${i.daysPending} days</span></div>`).join('');
}

/* ==========================================================================
   SUPERADMIN: AUDIT DASHBOARD OVERRIDE
   ========================================================================== */
async function renderSuperAdmin() {
  const uTbody = document.getElementById('sa-users-table'); 
  const logDiv = document.getElementById('sa-audit-logs');
  if(!uTbody || !logDiv || !supabaseClient) return;
  
  try {
      const { data: users } = await supabaseClient.from('app_users').select('*').order('created_at', {ascending: false});
      const { data: logs } = await supabaseClient.from('audit_logs').select('*').order('created_at', {ascending: false});
      
      if(users) {
          // Upgraded Table Headers (You might need to adjust the HTML <thead> slightly to match)
          uTbody.innerHTML = users.map(u => `
            <tr style="border-bottom: 1px solid var(--border); transition: background 0.2s;">
                <td style="padding:10px;">
                    <strong style="color: var(--primary);">${u.name}</strong>
                    <div class="text-xs text-muted mt-1" style="max-width: 180px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${u.bio || 'No bio provided'}">${u.bio || 'No bio provided'}</div>
                </td>
                <td style="padding:10px;">
                    <div>${u.email}</div>
                    <div class="text-xs font-semibold mt-1" style="color: var(--success);">📱 ${u.phone || 'N/A'}</div>
                </td>
                <td style="padding:10px;"><span class="badge badge-outline">${u.role}</span></td>
                <td style="padding:10px; font-weight:bold; color: var(--warning);">${u.points} ⭐</td>
            </tr>
          `).join('');
      }
      
      if(logs) {
        if(logs.length === 0) logDiv.innerHTML = '<p style="color:#94a3b8;">No audit logs yet.</p>';
        else logDiv.innerHTML = logs.map(l => `
            <div style="background: rgba(255,255,255,0.05); padding: 1rem; border-left: 4px solid #10b981; border-radius: 4px; margin-bottom: 0.8rem;">
                <div style="display:flex; justify-content:space-between; margin-bottom:5px;">
                    <strong style="color:#10b981;">[${l.action}]</strong>
                    <span style="font-size:0.75rem; color:#94a3b8;">${new Date(l.created_at).toLocaleString()}</span>
                </div>
                <div style="font-size:0.85rem;">User: <strong>${l.user_email}</strong> (${l.role})</div>
                <div style="font-size:0.85rem; color:#cbd5e1; margin-top:5px;">${l.details}</div>
            </div>
        `).join('');
      }
  } catch(e) { 
      console.error("SuperAdmin Fetch Error", e); 
  }
}
/* ==========================================================================
   16. SUPER PROFILE LOGIC
   ========================================================================== */
/* ==========================================================================
   PROFILE TAB SWITCHER
   ========================================================================== */
function switchProfileTab(tabId, element) {
  // 1. Update the active styling on the buttons (pills)
  const pills = element.parentElement.querySelectorAll('.tab-pill');
  pills.forEach(p => p.classList.remove('active'));
  element.classList.add('active');

  // 2. Hard-hide all tab content areas
  const tabs = ['ptab-timeline', 'ptab-feed', 'ptab-ai'];
  tabs.forEach(id => {
    const tab = document.getElementById(id);
    if (tab) {
        tab.classList.add('hidden');
        tab.style.display = 'none';
    }
  });

  // 3. Reveal the target tab and animate it in
  const target = document.getElementById(`ptab-${tabId}`);
  if (target) {
    target.classList.remove('hidden');
    target.style.display = 'block';
    
    // Add a smooth slide-up animation if GSAP is loaded
    if (typeof gsap !== 'undefined') {
        gsap.fromTo(target, { opacity: 0, y: 15 }, { opacity: 1, y: 0, duration: 0.4, ease: "power2.out" });
    }
  }
}

/* ==========================================================================
   DIGILOCKER / AADHAAR VERIFICATION SIMULATION
   ========================================================================== */
function initiateDigiLockerAuth() {
    showLoader();
    showToast("Connecting to DigiLocker API...", "primary", "🔐");
    
    setTimeout(() => {
        hideLoader();
        const verifyBox = document.getElementById('aadhaar-verification-box');
        const badge = document.getElementById('verified-badge-container');
        
        // Hide the prompt and show the verified badge
        if (verifyBox) verifyBox.style.display = 'none';
        if (badge) badge.classList.remove('hidden');
        
        // Pop animation for the badge
        if (typeof gsap !== 'undefined' && badge) {
            gsap.fromTo(badge, {scale: 0.5, opacity: 0}, {scale: 1, opacity: 1, duration: 0.5, ease: "back.out(1.7)"});
        }
        
        showToast("Identity Verified Successfully via DigiLocker!", "success", "✅");
        
        // Give the citizen 100 bonus points for verifying their identity
        if(typeof updateUserStats === 'function') {
            updateUserStats(100, 0, 0, "Verified Identity via DigiLocker");
        }
    }, 2500); // Simulates a 2.5 second API call
}


function mockAadhaarVerify() {
  const input = document.getElementById('aadhaar-input')?.value || "0000";
  if(input.length < 4) return showToast("Please enter a valid ID format.", "warning");
  
  showLoader();
  showToast("Sending OTP to registered mobile...", "primary", "📱");
  
  setTimeout(() => {
    hideLoader();
    const verifyBox = document.getElementById('aadhaar-verification-box');
    if (verifyBox) verifyBox.classList.add('hidden');
    
    const badge = document.getElementById('verified-badge-container');
    if (badge) badge.classList.remove('hidden');
    
    if(typeof gsap !== 'undefined') {
      gsap.fromTo(badge, {scale: 0.5, opacity: 0}, {scale: 1, opacity: 1, duration: 0.5, ease: "back.out(1.7)"});
    }
    
    showToast("Identity Verified Successfully!", "success", "✅");
    
    const scoreEl = document.querySelector('h1[style*="font-size: 3.5rem"]');
    if(scoreEl) {
      let score = parseInt(scoreEl.innerText);
      scoreEl.innerText = score + 150;
    }
  }, 2000);
}

/* ==========================================================================
   🚨 SUPABASE-CONNECTED SOS ENGINE
   ========================================================================== */
let isSOSActive = false; 

// We still keep a local array for immediate UI updates
window.activeSOSAlerts = [];
window.sosHistoryLogs = [];

// 1. Fetch existing alerts from the database on load
async function fetchSOSFromDB() {
    if (!supabaseClient) return;
    
    try {
        // Fetch active alerts for the radar
        const { data: activeAlerts } = await supabaseClient
            .from('sos_logs')
            .select('*')
            .eq('status', 'active')
            .order('created_at', { ascending: false });
            
        if (activeAlerts) window.activeSOSAlerts = activeAlerts;

        // Fetch all history for the ledger table
        const { data: historyLogs } = await supabaseClient
            .from('sos_logs')
            .select('*')
            .order('created_at', { ascending: false });
            
        if (historyLogs) window.sosHistoryLogs = historyLogs;
        
        renderSOSAlerts();
    } catch (err) {
        console.error("Failed to fetch SOS logs from DB", err);
    }
}

// 2. The Trigger Function
window.toggleSOS = function() {
  const banner = document.getElementById('sos-banner');
  const locDisplay = document.getElementById('prof-location');
  if (!banner) return showToast("System Error: UI element missing.", "danger");

  const btn = banner.querySelector('.btn');
  isSOSActive = !isSOSActive;
  
  if(isSOSActive) {
    banner.classList.add('active');
    btn.innerText = "Cancel SOS";
    btn.style.background = "#fffbfa";
    btn.style.color = "#ef4444";
    if (locDisplay) locDisplay.innerText = "⏳ Acquiring High-Accuracy GPS Lock...";
    showToast("EMERGENCY MODE ACTIVE: Locating...", "danger", "🚨");
    
    if(navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude.toFixed(6);
          const lng = pos.coords.longitude.toFixed(6);
          if (locDisplay) locDisplay.innerText = `📍 LIVE LOCK: Lat ${lat}, Lng ${lng}`;
          
          const sosId = 'SOS-' + Date.now();
          const newAlert = {
            id: sosId,
            user_name: currentUser && currentUser.name ? currentUser.name : 'Unknown Citizen',
            user_phone: currentUser && currentUser.phone ? currentUser.phone : 'No Phone Registered',
            lat: lat,
            lng: lng,
            status: 'active'
          };

          // Update local UI immediately
          window.activeSOSAlerts.unshift(newAlert);
          window.sosHistoryLogs.unshift(newAlert);
          renderSOSAlerts();
          
          // --- PUSH TO SUPABASE DATABASE ---
          if (supabaseClient) {
              const { error } = await supabaseClient.from('sos_logs').insert([newAlert]);
              if (error) console.error("Failed to save SOS to DB", error);
              
              // Log the audit
              if(typeof logAudit === 'function') {
                  await logAudit('EMERGENCY_SOS', `SOS Triggered. Location: Lat ${lat}, Lng ${lng}`);
              }
          }

          showToast(`Location secured in database & broadcasted!`, "success", "🛰️");
        },
        (err) => {
          if (locDisplay) locDisplay.innerText = "⚠️ GPS Lock Failed. Falling back to IP.";
          showToast("Could not get location. Ensure GPS is enabled.", "warning");
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    }
  } else {
    // DEACTIVATING SOS
    banner.classList.remove('active');
    btn.innerText = "Activate SOS";
    btn.style.background = "white";
    btn.style.color = "#ef4444";
    showToast("SOS Mode Deactivated.", "success", "✅");
    if (locDisplay) locDisplay.innerText = "📍 Tracking Paused";
    
    // Optional: You could auto-resolve the user's SOS here if they cancel it themselves
  }
};

// 3. Clear an individual SOS signal (Update DB status)
window.resolveSOS = async function(id) {
    // Remove from local active radar
    window.activeSOSAlerts = window.activeSOSAlerts.filter(a => a.id !== id);
    
    // --- UPDATE SUPABASE DATABASE ---
    if (supabaseClient) {
        await supabaseClient.from('sos_logs').update({ status: 'resolved' }).eq('id', id);
        if(typeof logAudit === 'function') {
            await logAudit('SOS_RESOLVED', `Dispatch unit sent for SOS ${id}.`);
        }
    }

    showToast("Emergency Dispatch Unit Sent. Database Updated.", "success", "🚓");
    
    // Refresh the tables to reflect the change
    await fetchSOSFromDB(); 
};

// 4. Render function for Admin/Govt Dashboards

    // Render function for Admin/Govt Dashboards
window.renderSOSAlerts = function() {
    const adminRadar = document.getElementById('admin-sos-radar');
    const adminList = document.getElementById('admin-sos-list');
    const govRadar = document.getElementById('gov-sos-radar');
    const govList = document.getElementById('gov-sos-list');

    // --- 1. RENDER ACTIVE RADAR ---
    if (window.activeSOSAlerts.length === 0) {
        if(adminRadar) adminRadar.classList.add('hidden');
        if(govRadar) govRadar.classList.add('hidden');
    } else {
        if(adminRadar) adminRadar.classList.remove('hidden');
        if(govRadar) govRadar.classList.remove('hidden');

        const cardsHTML = window.activeSOSAlerts.map(alert => {
            // Handle date formatting depending on DB vs Local
            let timeStr = alert.created_at ? new Date(alert.created_at).toLocaleTimeString() : new Date(alert.time).toLocaleTimeString();
            if (timeStr === "Invalid Date" && alert.time) timeStr = alert.time.split(',')[1] || alert.time;

            return `
            <div class="sos-alert-card" id="${alert.id}">
                <div style="display:flex; justify-content:space-between; margin-bottom: 10px;">
                    <span style="font-weight: 800; font-size: 1.1rem; color: #f87171;">${alert.user_name}</span>
                    <span class="text-xs" style="color: #94a3b8;">${timeStr}</span>
                </div>
                <div style="font-family: monospace; font-size: 0.85rem; color: #cbd5e1; margin-bottom: 5px;">📞 ${alert.user_phone}</div>
                <div style="font-family: monospace; font-size: 0.85rem; color: #cbd5e1; margin-bottom: 15px;">📍 Lat: ${alert.lat} | Lng: ${alert.lng}</div>
                <div style="display:flex; gap: 10px;">
                    <button class="sos-map-btn" onclick="window.open('https://www.google.com/maps?q=${alert.lat},${alert.lng}', '_blank')">🗺️ Open Map</button>
                    <button class="sos-map-btn" style="background: transparent; color: #cbd5e1; border-color: #475569;" onclick="resolveSOS('${alert.id}')">✅ Dispatch & Clear</button>
                </div>
            </div>
            `;
        }).join('');

        if (adminList) adminList.innerHTML = cardsHTML;
        if (govList) govList.innerHTML = cardsHTML;
    }

    // --- 2. RENDER RECORDED HISTORY TABLES ---
    const adminHistoryTable = document.getElementById('admin-sos-history-table');
    const govHistoryTable = document.getElementById('gov-sos-history-table');
    
    if (window.sosHistoryLogs.length > 0) {
        const historyHTML = window.sosHistoryLogs.map(log => {
            let fullDateStr = log.created_at ? new Date(log.created_at).toLocaleString() : log.time;
            let statusBadge = log.status === 'active' 
                ? `<span class="badge" style="background: var(--danger); color: white; border: none;">ACTIVE</span>` 
                : `<span class="badge" style="background: transparent; border: 1px solid var(--border); color: var(--text-secondary);">Resolved</span>`;

            return `
            <tr style="border-bottom: 1px solid var(--border); transition: background 0.2s;">
                <td style="padding: 1rem; font-weight: bold; color: ${log.status === 'active' ? 'var(--danger)' : 'var(--text-primary)'};">
                    ${log.user_name} <br> ${statusBadge}
                </td>
                <td style="padding: 1rem; font-family: monospace;">${log.user_phone}</td>
                <td style="padding: 1rem; font-family: monospace; color: var(--primary);">Lat: ${log.lat}, Lng: ${log.lng}</td>
                <td style="padding: 1rem; font-size: 0.8rem; color: var(--text-secondary);">${fullDateStr}</td>
                <td style="padding: 1rem;">
                    <button class="btn btn-outline text-xs" style="border-radius: 50px;" onclick="window.open('https://www.google.com/maps?q=${log.lat},${log.lng}', '_blank')">🗺️ Trace</button>
                </td>
            </tr>
            `;
        }).join('');

        if (adminHistoryTable) adminHistoryTable.innerHTML = historyHTML;
        if (govHistoryTable) govHistoryTable.innerHTML = historyHTML;
    } else {
        const emptyState = `<tr><td colspan="5" class="text-muted text-center" style="padding: 1.5rem;">No recorded SOS history.</td></tr>`;
        if (adminHistoryTable) adminHistoryTable.innerHTML = emptyState;
        if (govHistoryTable) govHistoryTable.innerHTML = emptyState;
    }
};

//     // Render Recorded History Tables
//     const adminHistoryTable = document.getElementById('admin-sos-history-table');
//     const govHistoryTable = document.getElementById('gov-sos-history-table');
    
//     if (window.sosHistoryLogs.length > 0) {
//         const historyHTML = window.sosHistoryLogs.map(log => {
//             let fullDateStr = log.created_at ? new Date(log.created_at).toLocaleString() : new Date().toLocaleString();
//             let statusBadge = log.status === 'active' 
//                 ? `<span class="badge" style="background: var(--danger); color: white; border: none;">ACTIVE</span>` 
//                 : `<span class="badge" style="background: transparent; border: 1px solid var(--border); color: var(--text-secondary);">Resolved</span>`;

//             return `
//             <tr style="border-bottom: 1px solid var(--border); transition: background 0.2s;">
//                 <td style="padding: 1rem; font-weight: bold; color: ${log.status === 'active' ? 'var(--danger)' : 'var(--text-primary)'};">
//                     ${log.user_name} <br> ${statusBadge}
//                 </td>
//                 <td style="padding: 1rem; font-family: monospace;">${log.user_phone}</td>
//                 <td style="padding: 1rem; font-family: monospace; color: var(--primary);">Lat: ${log.lat}, Lng: ${log.lng}</td>
//                 <td style="padding: 1rem; font-size: 0.8rem; color: var(--text-secondary);">${fullDateStr}</td>
//                 <td style="padding: 1rem;">
//                     <button class="btn btn-outline text-xs" style="border-radius: 50px;" onclick="window.open('http://googleusercontent.com/maps.google.com/?q=${log.lat},${log.lng}', '_blank')">🗺️ Trace</button>
//                 </td>
//             </tr>
//             `;
//         }).join('');

//         if (adminHistoryTable) adminHistoryTable.innerHTML = historyHTML;
//         if (govHistoryTable) govHistoryTable.innerHTML = historyHTML;
//     } else {
//         const emptyState = `<tr><td colspan="5" class="text-muted text-center" style="padding: 1.5rem;">No recorded SOS history.</td></tr>`;
//         if (adminHistoryTable) adminHistoryTable.innerHTML = emptyState;
//         if (govHistoryTable) govHistoryTable.innerHTML = emptyState;
//     }
// };

// Hook into the main rendering loop
const originalReRender = window.reRenderAllActive;
window.reRenderAllActive = async function() {
    await fetchSOSFromDB(); // Fetch fresh data from Supabase when changing views
    if(originalReRender) await originalReRender();
};

// Fetch data when the app initially loads
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(fetchSOSFromDB, 1000);
});
/* ==========================================================================
   17. THREE.JS GLOBAL HOLOGRAPHIC EMBLEM SYSTEM
   ========================================================================== */
// Using 'var' completely bypasses the Temporal Dead Zone initialization error
var sceneEmblem, cameraEmblem, rendererEmblem, emblemGroup;
var mouseEmblemX = 0, mouseEmblemY = 0;
var isEmblemInitialized = false;

async function init3DBackground() {
  // Prevent double-initialization or running without Three.js
  if (isEmblemInitialized || typeof THREE === 'undefined') return;

  // Create the background container dynamically if it doesn't exist
  let container = document.getElementById('city-3d-canvas');
  if (!container) {
      container = document.createElement('div');
      container.id = 'city-3d-canvas';
      document.body.insertBefore(container, document.body.firstChild);
  }

  sceneEmblem = new THREE.Scene();
  cameraEmblem = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  
  rendererEmblem = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  rendererEmblem.setSize(window.innerWidth, window.innerHeight);
  rendererEmblem.setPixelRatio(window.devicePixelRatio);
  container.appendChild(rendererEmblem.domElement);

  // Lighting setup
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.2); 
  sceneEmblem.add(ambientLight);
  
  const pointLight = new THREE.PointLight(0xffffff, 1.5); 
  pointLight.position.set(5, 5, 10);
  sceneEmblem.add(pointLight);

  emblemGroup = new THREE.Group();

  // 1. The glowing outer ring
  const ringGeo = new THREE.TorusGeometry(3.6, 0.03, 16, 100);
  const ringMat = new THREE.MeshStandardMaterial({ 
    color: 0x3b82f6, 
    emissive: 0x3b82f6, 
    emissiveIntensity: 0.8,
    transparent: true,
    opacity: 0.4
  });
  const outerRing = new THREE.Mesh(ringGeo, ringMat);
  outerRing.rotation.x = Math.PI / 2;

  // 2. The wireframe globe
  const globeGeo = new THREE.SphereGeometry(2.8, 22, 22);
  const globeMat = new THREE.MeshBasicMaterial({ 
    color: 0x6366f1, 
    wireframe: true, 
    transparent: true, 
    opacity: 0.1 
  });
  const globe = new THREE.Mesh(globeGeo, globeMat);

  // 3. The central Govt Logo
  const loader = new THREE.TextureLoader();
  const logoTex = loader.load('image_9.png'); 

  const sealGeo = new THREE.CircleGeometry(2.2, 64);
  const sealMat = new THREE.MeshBasicMaterial({ 
    color: 0xffffff, 
    map: logoTex, 
    transparent: true, 
    opacity: 1,
    side: THREE.DoubleSide
  });
  const sealDisc = new THREE.Mesh(sealGeo, sealMat);
  
  // Assemble the emblem
  emblemGroup.add(outerRing);
  emblemGroup.add(globe);
  emblemGroup.add(sealDisc);
  
  sceneEmblem.add(emblemGroup);
  cameraEmblem.position.z = 10;

  // Mouse tracking for parallax effect
  document.addEventListener('mousemove', (e) => {
    mouseEmblemX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseEmblemY = -(e.clientY / window.innerHeight) * 2 + 1;
  });

  // Animation Loop
  function animateEmblem() {
    requestAnimationFrame(animateEmblem);
    
    // Rotate the individual pieces
    emblemGroup.rotation.y += 0.004; 
    outerRing.rotation.z -= 0.008; 
    globe.rotation.y -= 0.002;

    // Smooth parallax camera movement based on mouse
    cameraEmblem.position.x += (mouseEmblemX * 1.8 - cameraEmblem.position.x) * 0.05;
    cameraEmblem.position.y += (mouseEmblemY * 1.8 - cameraEmblem.position.y) * 0.05;
    cameraEmblem.lookAt(sceneEmblem.position);

    rendererEmblem.render(sceneEmblem, cameraEmblem);
  }
  
  animateEmblem();

  // Handle Window Resizing gracefully
  window.addEventListener('resize', () => {
    if (!cameraEmblem || !rendererEmblem) return;
    cameraEmblem.aspect = window.innerWidth / window.innerHeight;
    cameraEmblem.updateProjectionMatrix();
    rendererEmblem.setSize(window.innerWidth, window.innerHeight);
  });

  // Mark as initialized and fade in
  isEmblemInitialized = true;
  container.classList.add('active');
}

// Auto-trigger the background slightly after page load so it doesn't stutter the main UI
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(init3DBackground, 1200);
});
// /* ==========================================================================
//    17. THREE.JS GLOBAL HOLOGRAPHIC EMBLEM SYSTEM
//    ========================================================================== */
// // Using 'var' completely bypasses the Temporal Dead Zone initialization error
// var sceneEmblem, cameraEmblem, rendererEmblem, emblemGroup;
// var mouseEmblemX = 0, mouseEmblemY = 0;
// var isEmblemInitialized = false;

// async function init3DBackground() {
//   // Prevent double-initialization or running without Three.js
//   if (isEmblemInitialized || typeof THREE === 'undefined') return;

//   // Create the background container dynamically if it doesn't exist
//   let container = document.getElementById('city-3d-canvas');
//   if (!container) {
//       container = document.createElement('div');
//       container.id = 'city-3d-canvas';
//       document.body.insertBefore(container, document.body.firstChild);
//   }

//   sceneEmblem = new THREE.Scene();
//   cameraEmblem = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  
//   rendererEmblem = new THREE.WebGLRenderer({ alpha: true, antialias: true });
//   rendererEmblem.setSize(window.innerWidth, window.innerHeight);
//   rendererEmblem.setPixelRatio(window.devicePixelRatio);
//   container.appendChild(rendererEmblem.domElement);

//   // Lighting setup
//   const ambientLight = new THREE.AmbientLight(0xffffff, 1.2); 
//   sceneEmblem.add(ambientLight);
  
//   const pointLight = new THREE.PointLight(0xffffff, 1.5); 
//   pointLight.position.set(5, 5, 10);
//   sceneEmblem.add(pointLight);

//   emblemGroup = new THREE.Group();

//   // 1. The glowing outer ring
//   const ringGeo = new THREE.TorusGeometry(3.6, 0.03, 16, 100);
//   const ringMat = new THREE.MeshStandardMaterial({ 
//     color: 0x3b82f6, 
//     emissive: 0x3b82f6, 
//     emissiveIntensity: 0.8,
//     transparent: true,
//     opacity: 0.4
//   });
//   const outerRing = new THREE.Mesh(ringGeo, ringMat);
//   outerRing.rotation.x = Math.PI / 2;

//   // 2. The wireframe globe
//   const globeGeo = new THREE.SphereGeometry(2.8, 22, 22);
//   const globeMat = new THREE.MeshBasicMaterial({ 
//     color: 0x6366f1, 
//     wireframe: true, 
//     transparent: true, 
//     opacity: 0.1 
//   });
//   const globe = new THREE.Mesh(globeGeo, globeMat);

//   // 3. The central Govt Logo
//   const loader = new THREE.TextureLoader();
//   const logoTex = loader.load('image_9.png'); 

//   const sealGeo = new THREE.CircleGeometry(2.2, 64);
//   const sealMat = new THREE.MeshBasicMaterial({ 
//     color: 0xffffff, 
//     map: logoTex, 
//     transparent: true, 
//     opacity: 1,
//     side: THREE.DoubleSide
//   });
//   const sealDisc = new THREE.Mesh(sealGeo, sealMat);
  
//   // Assemble the emblem
//   emblemGroup.add(outerRing);
//   emblemGroup.add(globe);
//   emblemGroup.add(sealDisc);
  
//   sceneEmblem.add(emblemGroup);
//   cameraEmblem.position.z = 10;

//   // Mouse tracking for parallax effect
//   document.addEventListener('mousemove', (e) => {
//     mouseEmblemX = (e.clientX / window.innerWidth) * 2 - 1;
//     mouseEmblemY = -(e.clientY / window.innerHeight) * 2 + 1;
//   });

//   // Animation Loop
//   function animateEmblem() {
//     requestAnimationFrame(animateEmblem);
    
//     // Rotate the individual pieces
//     emblemGroup.rotation.y += 0.004; 
//     outerRing.rotation.z -= 0.008; 
//     globe.rotation.y -= 0.002;

//     // Smooth parallax camera movement based on mouse
//     cameraEmblem.position.x += (mouseEmblemX * 1.8 - cameraEmblem.position.x) * 0.05;
//     cameraEmblem.position.y += (mouseEmblemY * 1.8 - cameraEmblem.position.y) * 0.05;
//     cameraEmblem.lookAt(sceneEmblem.position);

//     rendererEmblem.render(sceneEmblem, cameraEmblem);
//   }
  
//   animateEmblem();

//   // Handle Window Resizing gracefully
//   window.addEventListener('resize', () => {
//     if (!cameraEmblem || !rendererEmblem) return;
//     cameraEmblem.aspect = window.innerWidth / window.innerHeight;
//     cameraEmblem.updateProjectionMatrix();
//     rendererEmblem.setSize(window.innerWidth, window.innerHeight);
//   });

//   // Mark as initialized and fade in
//   isEmblemInitialized = true;
//   container.classList.add('active');
// }

// // Auto-trigger the background slightly after page load so it doesn't stutter the main UI
// document.addEventListener('DOMContentLoaded', () => {
//     setTimeout(init3DBackground, 1200);
// });
/* ==========================================================================
   18. NEW: 3D CITY PULSE GLOBE (ANALYTICS)
   ========================================================================== */
let globeScene, globeCamera, globeRenderer, dataGlobe;

function initAnalyticsGlobe() {
  const container = document.getElementById('analytics-3d-globe');
  if (!container || typeof THREE === 'undefined' || container.innerHTML !== "") return;

  globeScene = new THREE.Scene();
  globeCamera = new THREE.PerspectiveCamera(45, container.offsetWidth / container.offsetHeight, 0.1, 1000);
  
  globeRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  globeRenderer.setSize(container.offsetWidth, container.offsetHeight);
  container.appendChild(globeRenderer.domElement);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  globeScene.add(ambientLight);
  const pointLight = new THREE.PointLight(0x3b82f6, 2);
  pointLight.position.set(5, 3, 5);
  globeScene.add(pointLight);

  dataGlobe = new THREE.Group();
  const sphereGeo = new THREE.SphereGeometry(2, 32, 32);
  const sphereMat = new THREE.MeshBasicMaterial({ color: 0x1e3a8a, wireframe: true, transparent: true, opacity: 0.3 });
  const sphere = new THREE.Mesh(sphereGeo, sphereMat);
  dataGlobe.add(sphere);

  for (let i = 0; i < 30; i++) {
    const spikeHeight = Math.random() * 0.8 + 0.2;
    const spikeGeo = new THREE.CylinderGeometry(0.02, 0.02, spikeHeight, 8);
    spikeGeo.translate(0, spikeHeight/2, 0); 
    
    const color = spikeHeight > 0.7 ? 0xef4444 : (spikeHeight > 0.4 ? 0xf59e0b : 0x10b981);
    const spikeMat = new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.5 });
    
    const spike = new THREE.Mesh(spikeGeo, spikeMat);
    
    const phi = Math.acos(-1 + (2 * i) / 30);
    const theta = Math.sqrt(30 * Math.PI) * phi;
    
    spike.position.setFromSphericalCoords(2, phi, theta);
    spike.lookAt(0,0,0);
    spike.rotateX(Math.PI / 2);
    
    dataGlobe.add(spike);
  }

  globeScene.add(dataGlobe);
  globeCamera.position.z = 6;

  function animateGlobe() {
    requestAnimationFrame(animateGlobe);
    dataGlobe.rotation.y += 0.005;
    dataGlobe.rotation.x += 0.002;
    globeRenderer.render(globeScene, globeCamera);
  }
  
  animateGlobe();
}

/* ==========================================================================
   19. NEW: HYPER-DRIVE UPLOAD ANIMATION
   ========================================================================== */
function triggerWarpSpeed() {
  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.top = '0';
  canvas.style.left = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.zIndex = '99998'; 
  canvas.style.pointerEvents = 'none';
  document.body.appendChild(canvas);

  const warpRenderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true });
  warpRenderer.setSize(window.innerWidth, window.innerHeight);
  
  const warpScene = new THREE.Scene();
  const warpCamera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
  warpCamera.position.z = 1;

  const starGeo = new THREE.BufferGeometry();
  const starCount = 1000;
  const starPos = new Float32Array(starCount * 3);
  const starVel = [];

  for(let i=0; i<starCount; i++) {
    starPos[i*3] = (Math.random() - 0.5) * 20;
    starPos[i*3+1] = (Math.random() - 0.5) * 20;
    starPos[i*3+2] = (Math.random() - 0.5) * 20;
    starVel.push(Math.random() * 0.2 + 0.1);
  }

  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({color: 0x3b82f6, size: 0.05});
  const stars = new THREE.Points(starGeo, starMat);
  warpScene.add(stars);

  let frameId;
  function animateWarp() {
    const positions = starGeo.attributes.position.array;
    for(let i=0; i<starCount; i++) {
      positions[i*3+2] += starVel[i]; 
      if(positions[i*3+2] > 2) {
        positions[i*3+2] = -10;
      }
    }
    starGeo.attributes.position.needsUpdate = true;
    warpRenderer.render(warpScene, warpCamera);
    frameId = requestAnimationFrame(animateWarp);
  }

  animateWarp();

  setTimeout(() => {
    cancelAnimationFrame(frameId);
    starGeo.dispose();
    starMat.dispose();
    warpRenderer.dispose();
    canvas.remove();
  }, 2500);
}


/* ==========================================================================
   20. ANIMATION 1 — Holographic Cyber-City (Hero Section Background)
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('hero-city-canvas');
  if (!container || typeof THREE === 'undefined') return;

  const isMobile = window.innerWidth < 768;
  const numBuildings = isMobile ? 20 : 40; // Increased count for wireframe density

  const scene = new THREE.Scene();
  // Add fog that matches your CSS gradient background so buildings fade out smoothly
  scene.fog = new THREE.FogExp2(0x1e3a8a, 0.035);

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / container.offsetHeight, 0.1, 1000);
  // Adjusted camera to sit slightly higher and look down, keeping the center clear for text
  camera.position.set(0, 12, 35);
  camera.lookAt(0, 2, 0);

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(window.innerWidth, container.offsetHeight);
  renderer.setPixelRatio(window.devicePixelRatio); // Crisper lines on high-res displays
  container.appendChild(renderer.domElement);

  // Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
  scene.add(ambientLight);
  const dirLight = new THREE.DirectionalLight(0x60a5fa, 1.5);
  dirLight.position.set(10, 20, 10);
  scene.add(dirLight);

  // Buildings Group
  const buildings = [];
  const cityGroup = new THREE.Group();
  
  for (let i = 0; i < numBuildings; i++) {
    const height = Math.random() * 8 + 2;
    const width = Math.random() * 2 + 1;
    const depth = Math.random() * 2 + 1;
    
    const geo = new THREE.BoxGeometry(width, height, depth);
    geo.translate(0, height / 2, 0); 
    
    // THE FIX: Premium Holographic Wireframe Material
    const mat = new THREE.MeshPhysicalMaterial({ 
      color: 0x60a5fa, // Bright cyber blue
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.25,
      wireframe: true, // This stops it from looking like heavy dark blocks!
      roughness: 0.1,
      metalness: 0.8
    });
    
    const building = new THREE.Mesh(geo, mat);
    
    // Spread them out wider so they don't bunch up right behind the text
    building.position.x = (Math.random() - 0.5) * 60;
    building.position.z = (Math.random() - 0.5) * 50 - 10; // Push back slightly
    
    buildings.push({
      mesh: building,
      baseScaleY: 1,
      offset: Math.random() * Math.PI * 2,
      speed: Math.random() * 0.02 + 0.01
    });
    
    cityGroup.add(building);
  }
  
  // Angle the entire city slightly for depth
  cityGroup.rotation.x = 0.1;
  scene.add(cityGroup);

  let time = 0;
  function animate() {
    requestAnimationFrame(animate);
    time += 0.03;

    // Slow cinematic pan
    cityGroup.rotation.y += 0.0005;

    // Smooth breathing effect for buildings
    buildings.forEach((b) => {
      b.mesh.scale.y = b.baseScaleY + Math.sin(time * b.speed + b.offset) * 0.1;
    });

    renderer.render(scene, camera);
  }
  animate();

  window.addEventListener('resize', () => {
    if (!container) return;
    camera.aspect = window.innerWidth / container.offsetHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, container.offsetHeight);
  });
});
/* ==========================================================================
   21. ANIMATION 2 — Interactive Particle Network (How CiviSync Works)
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('network-canvas');
  if (!container || typeof THREE === 'undefined' || window.innerWidth < 768) return;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, container.offsetWidth / container.offsetHeight, 0.1, 100);
  camera.position.z = 12;

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(container.offsetWidth, container.offsetHeight);
  container.appendChild(renderer.domElement);

  const nodes = [];
  const labels = [];
  const nodePositions = [
    new THREE.Vector3(-6, -1, 0),
    new THREE.Vector3(-2, 1, 0),
    new THREE.Vector3(2, 1, 0),
    new THREE.Vector3(6, -1, 0)
  ];

  // Create Nodes
  const nodeGeo = new THREE.SphereGeometry(0.4, 32, 32);
  const nodeMat = new THREE.MeshBasicMaterial({ color: 0x00b4d8 });

  nodePositions.forEach((pos, i) => {
    const mesh = new THREE.Mesh(nodeGeo, nodeMat);
    mesh.position.copy(pos);
    mesh.userData = { id: i };
    scene.add(mesh);
    nodes.push(mesh);
    
    const label = document.getElementById(`net-label-${i}`);
    if (label) labels.push({ el: label, pos: pos });
  });

  // Create Dashed Lines
  const lineMat = new THREE.LineDashedMaterial({
    color: 0xffffff,
    linewidth: 1,
    scale: 1,
    dashSize: 0.2,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.2
  });

  for (let i = 0; i < nodePositions.length - 1; i++) {
    const geometry = new THREE.BufferGeometry().setFromPoints([nodePositions[i], nodePositions[i+1]]);
    const line = new THREE.Line(geometry, lineMat);
    line.computeLineDistances();
    scene.add(line);
  }

  // Interaction Setup
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let particles = [];

  container.addEventListener('click', (event) => {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(nodes);

    if (intersects.length > 0) {
      triggerRipple(intersects[0].object.position);
    }
  });

  function triggerRipple(origin) {
    const particleCount = 20;
    const pGeo = new THREE.SphereGeometry(0.05, 8, 8);
    
    for (let i = 0; i < particleCount; i++) {
      const pMat = new THREE.MeshBasicMaterial({ color: 0x00b4d8, transparent: true, opacity: 1 });
      const pMesh = new THREE.Mesh(pGeo, pMat);
      pMesh.position.copy(origin);
      
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.sin(phi) * Math.sin(theta),
        Math.cos(phi)
      );

      scene.add(pMesh);
      particles.push({
        mesh: pMesh,
        dir: dir,
        speed: 0.15,
        life: 1.0 
      });
    }
  }

  function updateLabels() {
    labels.forEach(item => {
      const vector = item.pos.clone();
      vector.project(camera);
      
      const x = (vector.x * .5 + .5) * container.offsetWidth;
      const y = (vector.y * -.5 + .5) * container.offsetHeight;
      
      item.el.style.left = `${x}px`;
      item.el.style.top = `${y + 35}px`; 
    });
  }

  function animate() {
    requestAnimationFrame(animate);

    for (let i = particles.length - 1; i >= 0; i--) {
      let p = particles[i];
      p.mesh.position.addScaledVector(p.dir, p.speed);
      
      p.speed *= 0.95; 
      p.life -= 0.016; 
      p.mesh.material.opacity = Math.max(0, p.life);

      if (p.life <= 0) {
        scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        particles.splice(i, 1);
      }
    }

    updateLabels();
    renderer.render(scene, camera);
  }
  animate();

  window.addEventListener('resize', () => {
    if (!container) return;
    camera.aspect = container.offsetWidth / container.offsetHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.offsetWidth, container.offsetHeight);
  });
});
// /* ==========================================================================
//    🔥 RESTORED: GLOBAL HOLOGRAPHIC EMBLEM SYSTEM (GOVT LOGO)
//    ========================================================================== */
// let sceneEmblem, cameraEmblem, rendererEmblem;
// let mouseEmblemX = 0, mouseEmblemY = 0;
// let isEmblemInitialized = false;

// async function init3DBackground() {
//   if (isEmblemInitialized || typeof THREE === 'undefined') return;

//   // Create the container dynamically if it doesn't exist
//   let container = document.getElementById('city-3d-canvas');
//   if (!container) {
//       container = document.createElement('div');
//       container.id = 'city-3d-canvas';
//       document.body.insertBefore(container, document.body.firstChild);
//   }

//   sceneEmblem = new THREE.Scene();
//   cameraEmblem = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  
//   rendererEmblem = new THREE.WebGLRenderer({ alpha: true, antialias: true });
//   rendererEmblem.setSize(window.innerWidth, window.innerHeight);
//   rendererEmblem.setPixelRatio(window.devicePixelRatio);
//   container.appendChild(rendererEmblem.domElement);

//   const ambientLight = new THREE.AmbientLight(0xffffff, 1.2); 
//   sceneEmblem.add(ambientLight);
  
//   const pointLight = new THREE.PointLight(0xffffff, 1.5); 
//   pointLight.position.set(5, 5, 10);
//   sceneEmblem.add(pointLight);

//   emblemGroup = new THREE.Group();

//   const ringGeo = new THREE.TorusGeometry(3.6, 0.03, 16, 100);
//   const ringMat = new THREE.MeshStandardMaterial({ 
//     color: 0x3b82f6, 
//     emissive: 0x3b82f6, 
//     emissiveIntensity: 0.8,
//     transparent: true,
//     opacity: 0.4
//   });
//   const outerRing = new THREE.Mesh(ringGeo, ringMat);
//   outerRing.rotation.x = Math.PI / 2;

//   const globeGeo = new THREE.SphereGeometry(2.8, 22, 22);
//   const globeMat = new THREE.MeshBasicMaterial({ 
//     color: 0x6366f1, 
//     wireframe: true, 
//     transparent: true, 
//     opacity: 0.1 
//   });
//   const globe = new THREE.Mesh(globeGeo, globeMat);

//   // Note: Make sure "image_9.png" is still in your folder!
//   const loader = new THREE.TextureLoader();
//   const logoTex = loader.load('image_9.png'); 

//   const sealGeo = new THREE.CircleGeometry(2.2, 64);
//   const sealMat = new THREE.MeshBasicMaterial({ 
//     color: 0xffffff, 
//     map: logoTex, 
//     transparent: true, 
//     opacity: 1,
//     side: THREE.DoubleSide
//   });
//   const sealDisc = new THREE.Mesh(sealGeo, sealMat);
  
//   emblemGroup.add(outerRing);
//   emblemGroup.add(globe);
//   emblemGroup.add(sealDisc);
  
//   sceneEmblem.add(emblemGroup);
//   cameraEmblem.position.z = 10;

//   document.addEventListener('mousemove', (e) => {
//     mouseEmblemX = (e.clientX / window.innerWidth) * 2 - 1;
//     mouseEmblemY = -(e.clientY / window.innerHeight) * 2 + 1;
//   });

//   function animateEmblem() {
//     requestAnimationFrame(animateEmblem);
    
//     emblemGroup.rotation.y += 0.004; 
//     outerRing.rotation.z -= 0.008; 
//     globe.rotation.y -= 0.002;

//     cameraEmblem.position.x += (mouseEmblemX * 1.8 - cameraEmblem.position.x) * 0.05;
//     cameraEmblem.position.y += (mouseEmblemY * 1.8 - cameraEmblem.position.y) * 0.05;
//     cameraEmblem.lookAt(sceneEmblem.position);

//     rendererEmblem.render(sceneEmblem, cameraEmblem);
//   }
  
//   animateEmblem();

//   window.addEventListener('resize', () => {
//     cameraEmblem.aspect = window.innerWidth / window.innerHeight;
//     cameraEmblem.updateProjectionMatrix();
//     rendererEmblem.setSize(window.innerWidth, window.innerHeight);
//   });

//   isEmblemInitialized = true;
//   container.classList.add('active');
// }

// // Auto-trigger it slightly after page load so it doesn't block your hero animations!
// document.addEventListener('DOMContentLoaded', () => {
//     setTimeout(init3DBackground, 1200);
// });
/* ==========================================================================
   22. ANIMATION 3 — Rising 3D Stats Bars (Stats Section - OVERLAP FIXED)
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const triggerSection = document.getElementById('stats-trigger-section');
  const container = document.getElementById('stats-bars-canvas');
  if (!container || !triggerSection || typeof THREE === 'undefined') return;

  const scene = new THREE.Scene();
  
  const aspect = container.offsetWidth / container.offsetHeight;
  const frustumSize = 10;
  const camera = new THREE.OrthographicCamera(frustumSize * aspect / -2, frustumSize * aspect / 2, frustumSize / 2, frustumSize / -2, 0.1, 100);
  
  // 🔥 FIX: Move camera higher up and angle it downwards so the bars render below the text
  camera.position.set(10, 15, 10);
  camera.lookAt(0, -2, 0);

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(container.offsetWidth, container.offsetHeight);
  container.appendChild(renderer.domElement);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
  scene.add(ambientLight);

  const barData = [
    { targetVal: 48, color: 0x00b4d8, finalHeight: 3, xPos: -4 },
    { targetVal: 12450, color: 0x0077b6, finalHeight: 6, xPos: 0 },
    { targetVal: 85, color: 0x90e0ef, finalHeight: 4.5, xPos: 4 }
  ];

  const bars = [];
  
  barData.forEach(data => {
    const geo = new THREE.BoxGeometry(1.5, 1, 1.5);
    geo.translate(0, 0.5, 0); 
    const mat = new THREE.MeshStandardMaterial({ 
      color: data.color,
      roughness: 0.3,
      metalness: 0.2,
      emissive: data.color,
      emissiveIntensity: 0.2
    });
    
    const mesh = new THREE.Mesh(geo, mat);
    // 🔥 FIX: Anchor the meshes significantly lower on the Y-axis (-5 instead of -3)
    mesh.position.set(data.xPos, -5, -1); 
    mesh.scale.y = 0.01; 
    
    scene.add(mesh);
    
    const pLight = new THREE.PointLight(data.color, 1, 10);
    pLight.position.set(data.xPos, 5, 0);
    scene.add(pLight);

    bars.push({ mesh: mesh, targetHeight: data.finalHeight, currentFrame: 0, totalFrames: 90 });
  });

  let animationTriggered = false;

  function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }

  function animateBars() {
    let allDone = true;
    bars.forEach(bar => {
      if (bar.currentFrame < bar.totalFrames) {
        allDone = false;
        bar.currentFrame++;
        const progress = bar.currentFrame / bar.totalFrames;
        const easedProgress = easeOutCubic(progress);
        bar.mesh.scale.y = Math.max(0.01, bar.targetHeight * easedProgress);
      }
    });

    renderer.render(scene, camera);
    if (!allDone) requestAnimationFrame(animateBars);
  }

  function startCounters() {
    const counters = document.querySelectorAll('.anim-counter');
    counters.forEach(counter => {
      const target = +counter.getAttribute('data-target');
      const duration = 1500; 
      const increment = target / (duration / 16); 
      let current = 0;
      
      const updateCounter = () => {
        current += increment;
        if (current < target) {
          counter.innerText = Math.ceil(current);
          requestAnimationFrame(updateCounter);
        } else {
          counter.innerText = target;
        }
      };
      updateCounter();
    });
  }

  const observer = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && !animationTriggered) {
      animationTriggered = true;
      animateBars();
      startCounters();
    }
  }, { threshold: 0.5 });

  observer.observe(triggerSection);
  renderer.render(scene, camera);

  window.addEventListener('resize', () => {
    if (!container) return;
    const newAspect = container.offsetWidth / container.offsetHeight;
    camera.left = -frustumSize * newAspect / 2;
    camera.right = frustumSize * newAspect / 2;
    camera.top = frustumSize / 2;
    camera.bottom = -frustumSize / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(container.offsetWidth, container.offsetHeight);
    renderer.render(scene, camera);
  });
});
/* ==========================================================================
   🔥 AUTHORITY RESOLUTION UPLOAD LOGIC
   ========================================================================== */
let pendingAfterImageBase64 = null;

function toggleResolutionUpload() {
    const statDropdown = document.getElementById('admin-sel-stat');
    const uploadZone = document.getElementById('admin-resolution-upload');
    
    if (statDropdown && uploadZone) {
        // Show upload zone ONLY when 'Resolved' is selected
        if (statDropdown.value === 'resolved') {
            uploadZone.style.display = 'block';
        } else {
            uploadZone.style.display = 'none';
        }
    }
}

function handleAfterImageUpload(e) {
    const file = e.target.files[0];
    if(file) {
        const reader = new FileReader();
        reader.onload = function(event) {
            const img = new Image();
            img.onload = function() {
                // Compress and scale the image just like the citizen upload
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const scaleSize = 600 / img.width;
                canvas.width = 600;
                canvas.height = img.height * scaleSize;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                
                // Store it in our global variable
                pendingAfterImageBase64 = canvas.toDataURL('image/jpeg', 0.6);
                
                // Show the preview in the UI
                const preview = document.getElementById('admin-after-preview');
                if(preview) {
                    preview.src = pendingAfterImageBase64;
                    preview.style.display = 'block';
                }
            }
            img.src = event.target.result;
        }
        reader.readAsDataURL(file);
    }
}
/* ==========================================================================
   🔔 NOTIFICATION COMMAND CENTER (GSAP + Three.js)
   ========================================================================== */
let unreadNotifsCount = 0;
let isNotif3DInitialized = false;

function initNotifHeader3D() {
    const container = document.getElementById('notif-3d-header');
    if (!container || typeof THREE === 'undefined' || isNotif3DInitialized) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, container.offsetWidth / container.offsetHeight, 0.1, 100);
    camera.position.z = 5;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(container.offsetWidth, container.offsetHeight);
    container.appendChild(renderer.domElement);

    // Create Neural Particles
    const particles = new THREE.BufferGeometry();
    const particleCount = 60;
    const posArray = new Float32Array(particleCount * 3);

    for(let i = 0; i < particleCount * 3; i++) {
        posArray[i] = (Math.random() - 0.5) * 10;
    }

    particles.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    const material = new THREE.PointsMaterial({ 
        size: 0.08, 
        color: 0x60a5fa, 
        transparent: true, 
        opacity: 0.6 
    });
    const particleMesh = new THREE.Points(particles, material);
    scene.add(particleMesh);

    function animateNotif3D() {
        requestAnimationFrame(animateNotif3D);
        particleMesh.rotation.x += 0.001;
        particleMesh.rotation.y += 0.002;
        renderer.render(scene, camera);
    }
    animateNotif3D();
    isNotif3DInitialized = true;
}

function toggleNotifications() {
    const panel = document.getElementById('notification-panel');
    if (!panel) return;

    // Initialize 3D header the first time it opens
    if (!isNotif3DInitialized) initNotifHeader3D();

    if (panel.classList.contains('hidden')) {
        panel.classList.remove('hidden');
        
        // Reset the badge count when opening
        unreadNotifsCount = 0;
        const badge = document.getElementById('notif-count');
        if(badge) badge.classList.add('hidden');

        // 🔥 GSAP ANIMATION IN
        if (typeof gsap !== 'undefined') {
            gsap.fromTo(panel,
                { opacity: 0, scale: 0.8, y: -20, transformOrigin: "top right" },
                { opacity: 1, scale: 1, y: 0, duration: 0.5, ease: "back.out(1.2)" }
            );
            
            // Stagger animate the items inside
            const items = document.querySelectorAll('.notif-item');
            if(items.length > 0) {
                gsap.fromTo(items,
                    { opacity: 0, x: 30 },
                    { opacity: 1, x: 0, duration: 0.4, stagger: 0.08, ease: "power2.out", delay: 0.1 }
                );
            }
        }
    } else {
        // 🔥 GSAP ANIMATION OUT
        if (typeof gsap !== 'undefined') {
            gsap.to(panel, {
                opacity: 0, scale: 0.9, y: -10, duration: 0.2, ease: "power2.in",
                onComplete: () => panel.classList.add('hidden')
            });
        } else {
            panel.classList.add('hidden');
        }
        
        // Remove "unread" highlight styling when closing panel
        document.querySelectorAll('.notif-item.unread').forEach(item => {
            item.classList.remove('unread');
            item.style.borderLeftColor = 'var(--border)';
        });
    }
}

// Function to push a new alert to the panel
function addSystemAlert(title, message, type = 'primary') {
    const list = document.getElementById('notif-list');
    const badge = document.getElementById('notif-count');
    const emptyState = document.getElementById('notif-empty-state');
    if (!list) return;

    if (emptyState) emptyState.style.display = 'none';

    let borderColor = 'var(--primary)';
    let icon = '🔔';
    
    if(type === 'success') { borderColor = 'var(--success)'; icon = '✅'; }
    if(type === 'warning') { borderColor = 'var(--warning)'; icon = '⚠️'; }
    if(type === 'danger') { borderColor = 'var(--danger)'; icon = '🚨'; }

    const timeString = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});

    const notifHTML = `
        <div class="notif-item unread" style="border-left-color: ${borderColor}">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom: 4px;">
                <div style="font-weight: 700; font-size: 0.9rem; color: white;">${icon} ${title}</div>
                <div class="text-xs text-muted">${timeString}</div>
            </div>
            <div style="font-size: 0.8rem; color: #cbd5e1; line-height: 1.4;">${message}</div>
        </div>
    `;

    // Insert at the top of the list
    list.insertAdjacentHTML('afterbegin', notifHTML);

    // Update the floating red badge counter
    unreadNotifsCount++;
    if(badge) {
        badge.innerText = unreadNotifsCount;
        badge.classList.remove('hidden');
        
        // Make the badge "pop" to grab attention
        if(typeof gsap !== 'undefined') {
            gsap.fromTo(badge, {scale: 0.5}, {scale: 1.3, duration: 0.2, yoyo: true, repeat: 1, ease: "power1.inOut"});
        }
    }
}

function clearAllNotifications() {
    const list = document.getElementById('notif-list');
    if (list) {
        if(typeof gsap !== 'undefined') {
            gsap.to('.notif-item', { opacity: 0, x: 50, duration: 0.3, stagger: 0.05, onComplete: () => {
                list.innerHTML = `<div class="text-center text-muted text-sm" style="padding: 2rem 0;" id="notif-empty-state">System log cleared.</div>`;
            }});
        } else {
            list.innerHTML = `<div class="text-center text-muted text-sm" style="padding: 2rem 0;" id="notif-empty-state">System log cleared.</div>`;
        }
    }
}
/* ==========================================================================
   🌐 TINY HOLOGRAPHIC LANGUAGE GLOBE (THREE.JS)
   ========================================================================== */
let langGlobeScene, langGlobeCamera, langGlobeRenderer, langGlobeMesh;
let isLangGlobeInitialized = false;

function initLangGlobe() {
    const container = document.getElementById('lang-3d-globe');
    if (!container || typeof THREE === 'undefined' || isLangGlobeInitialized) return;

    langGlobeScene = new THREE.Scene();
    langGlobeCamera = new THREE.PerspectiveCamera(45, container.offsetWidth / container.offsetHeight, 0.1, 100);
    langGlobeCamera.position.z = 2.8; // Zoom level

    langGlobeRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    langGlobeRenderer.setSize(container.offsetWidth, container.offsetHeight);
    container.appendChild(langGlobeRenderer.domElement);

    // The wireframe globe (Crisp Corporate Blue)
    const globeGeo = new THREE.SphereGeometry(1, 12, 12); 
    const globeMat = new THREE.MeshBasicMaterial({ 
        color: 0x2563eb, // Matches var(--primary)
        wireframe: true, 
        transparent: true, 
        opacity: 1 
    });
    langGlobeMesh = new THREE.Mesh(globeGeo, globeMat);
    langGlobeScene.add(langGlobeMesh);

    // Inner solid core (Clean frosted glass look)
    const coreGeo = new THREE.SphereGeometry(0.85, 16, 16);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    langGlobeScene.add(coreMesh);

    // Spin animation
    function animateLangGlobe() {
        requestAnimationFrame(animateLangGlobe);
        langGlobeMesh.rotation.y += 0.015;
        langGlobeMesh.rotation.x += 0.005;
        langGlobeRenderer.render(langGlobeScene, langGlobeCamera);
    }
    animateLangGlobe();
    
    // 🔥 GSAP Hover Interactivity
    const wrapper = document.getElementById('lang-toggle-wrapper');
    if(wrapper && typeof gsap !== 'undefined') {
        wrapper.addEventListener('mouseenter', () => {
            gsap.to(langGlobeMesh.scale, {x: 1.15, y: 1.15, z: 1.15, duration: 0.4, ease: "back.out(1.5)"});
            langGlobeMesh.material.color.setHex(0x3b82f6); // Lighter blue hover
        });
        wrapper.addEventListener('mouseleave', () => {
            gsap.to(langGlobeMesh.scale, {x: 1, y: 1, z: 1, duration: 0.4, ease: "power2.out"});
            langGlobeMesh.material.color.setHex(0x2563eb); // Revert to primary blue
        });
    }

    isLangGlobeInitialized = true;
}

// Initialize along with other 3D components on load
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(initLangGlobe, 1600); 
});
/* ==========================================================================
   📱 SMART MOBILE MENU CONTROLLER & THREE.JS ENGINE
   ========================================================================== */
function toggleMobileMenu() {
  const hamburger = document.getElementById('hamburger');
  const overlay = document.getElementById('mobile-menu-overlay');

  hamburger.classList.toggle('active');
  const isActive = overlay.classList.toggle('active');

  // Trigger Three.js background only when opened for performance
  if (isActive && !window.mobileMenu3DInitialized) {
    initMobileMenu3D();
  }

  // Lock the body scroll so the user can't scroll the site behind the menu
  if (isActive) {
    document.body.style.overflow = 'hidden';
  } else {
    document.body.style.overflow = '';
  }
}

// Automatically close the menu after clicking a link
function closeMobileMenu() {
  const hamburger = document.getElementById('hamburger');
  const overlay = document.getElementById('mobile-menu-overlay');
  if(hamburger) hamburger.classList.remove('active');
  if(overlay) overlay.classList.remove('active');
  document.body.style.overflow = '';
}

// Wrapper for your existing navigate function
function navigateMobile(viewId) {
  navigate(viewId);
  closeMobileMenu();
}

// --- The Three.js Holographic Background for the Menu ---
window.mobileMenu3DInitialized = false;

function initMobileMenu3D() {
  const container = document.getElementById('mobile-menu-3d-bg');
  if (!container || typeof THREE === 'undefined') return;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.z = 40;

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  // 1. Create a dynamic floating particle wave
  const particleCount = 300;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(particleCount * 3);
  const phases = new Float32Array(particleCount);

  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 100; // x
    positions[i * 3 + 1] = (Math.random() - 0.5) * 100; // y
    positions[i * 3 + 2] = (Math.random() - 0.5) * 50;  // z
    phases[i] = Math.random() * Math.PI * 2;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.PointsMaterial({
    color: 0x3b82f6, // Primary Blue
    size: 0.8,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending
  });

  const particles = new THREE.Points(geometry, material);
  scene.add(particles);

  // 2. Add a massive, slow-rotating wireframe TorusKnot in the center
  const torusGeo = new THREE.TorusKnotGeometry(12, 2, 100, 16);
  const torusMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6, // Purple
      wireframe: true,
      transparent: true,
      opacity: 0.15
  });
  const torus = new THREE.Mesh(torusGeo, torusMat);
  scene.add(torus);

  let time = 0;
  function animate() {
    requestAnimationFrame(animate);
    time += 0.02;

    // Spin the central geometry
    torus.rotation.x += 0.002;
    torus.rotation.y += 0.004;

    // Animate the particles to look like a breathing data wave
    const pos = particles.geometry.attributes.position.array;
    const phs = particles.geometry.attributes.phase.array;

    for (let i = 0; i < particleCount; i++) {
        pos[i * 3 + 1] += Math.sin(time + phs[i]) * 0.05;
    }
    particles.geometry.attributes.position.needsUpdate = true;
    particles.rotation.y = time * 0.05; // Slowly rotate the whole cloud

    renderer.render(scene, camera);
  }

  animate();

  window.addEventListener('resize', () => {
    if (!container.offsetParent) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.mobileMenu3DInitialized = true;
}
/* ==========================================================================
   🔥 3D HOLOGRAPHIC WELCOME POPUP ENGINE (SHOWS ON EVERY RELOAD)
   ========================================================================== */
let welcomeScene, welcomeCamera, welcomeRenderer, welcomeGroup;
let welcomeAnimationId;
let isWelcomeClosed = false;

function initWelcomePopup() {
    // Session storage check REMOVED so it fires every time!

    const overlay = document.getElementById('welcome-popup-overlay');
    const container = document.getElementById('welcome-3d-canvas');
    if (!overlay || !container || typeof THREE === 'undefined') return;

    // Reset the closed flag so it can re-animate if needed
    isWelcomeClosed = false;

    // Show popup & lock background scrolling
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';

    // 2. Setup Three.js Scene
    welcomeScene = new THREE.Scene();
    welcomeCamera = new THREE.PerspectiveCamera(45, container.offsetWidth / container.offsetHeight, 0.1, 100);
    welcomeCamera.position.z = 6.5;

    welcomeRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    welcomeRenderer.setSize(container.offsetWidth, container.offsetHeight);
    welcomeRenderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(welcomeRenderer.domElement);

    // 3. Lighting for a "Cyberpunk" feel
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    welcomeScene.add(ambientLight);
    
    const blueLight = new THREE.DirectionalLight(0x3b82f6, 3);
    blueLight.position.set(5, 5, 5);
    welcomeScene.add(blueLight);
    
    const purpleLight = new THREE.PointLight(0x8b5cf6, 3);
    purpleLight.position.set(-5, -5, 2);
    welcomeScene.add(purpleLight);

    welcomeGroup = new THREE.Group();

    // 4. Inner Core (Solid Crystal Octahedron)
    const coreGeo = new THREE.OctahedronGeometry(1.2, 0);
    const coreMat = new THREE.MeshPhysicalMaterial({
        color: 0x2563eb,
        emissive: 0x1e3a8a,
        roughness: 0.1,
        metalness: 0.9,
        transparent: true,
        opacity: 0.85
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    welcomeGroup.add(core);

    // 5. Outer Shell (Wireframe Icosahedron)
    const shellGeo = new THREE.IcosahedronGeometry(1.6, 1);
    const shellMat = new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        wireframe: true,
        transparent: true,
        opacity: 0.25
    });
    const shell = new THREE.Mesh(shellGeo, shellMat);
    welcomeGroup.add(shell);

    // 6. Orbital Rings
    const ringGeo1 = new THREE.TorusGeometry(2.2, 0.02, 16, 100);
    const ringMat1 = new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.8 });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI / 3;
    welcomeGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(2.5, 0.02, 16, 100);
    const ringMat2 = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.5 });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.y = Math.PI / 3;
    welcomeGroup.add(ring2);

    // 7. Floating Data Particles
    const particleGeo = new THREE.BufferGeometry();
    const particleCount = 150;
    const posArray = new Float32Array(particleCount * 3);
    for(let i = 0; i < particleCount * 3; i++) {
        posArray[i] = (Math.random() - 0.5) * 8;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    const particleMat = new THREE.PointsMaterial({ size: 0.04, color: 0xffffff, transparent: true, opacity: 0.6 });
    const particles = new THREE.Points(particleGeo, particleMat);
    welcomeGroup.add(particles);

    welcomeScene.add(welcomeGroup);

    // 8. Mouse Tracking for Interactive Parallax
    let targetX = 0;
    let targetY = 0;
    container.addEventListener('mousemove', (e) => {
        const rect = container.getBoundingClientRect();
        targetX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        targetY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    });

    // 9. Animation Loop
    let time = 0;
    function animate() {
        if (isWelcomeClosed) return;
        welcomeAnimationId = requestAnimationFrame(animate);
        time += 0.01;

        // Auto-rotation
        core.rotation.y += 0.01;
        core.rotation.x += 0.005;
        shell.rotation.y -= 0.005;
        shell.rotation.z += 0.002;
        ring1.rotation.z -= 0.01;
        ring2.rotation.x += 0.01;
        particles.rotation.y += 0.002;

        // Smooth breathing/floating effect
        welcomeGroup.position.y = Math.sin(time * 2.5) * 0.15;

        // Ease toward mouse position
        welcomeGroup.rotation.x += (targetY * 0.3 - welcomeGroup.rotation.x) * 0.05;
        welcomeGroup.rotation.y += (targetX * 0.3 - welcomeGroup.rotation.y) * 0.05;

        welcomeRenderer.render(welcomeScene, welcomeCamera);
    }
    animate();

    window.addEventListener('resize', resizeWelcomeCanvas);
}

function resizeWelcomeCanvas() {
    const container = document.getElementById('welcome-3d-canvas');
    if (!container || !welcomeCamera || !welcomeRenderer) return;
    welcomeCamera.aspect = container.offsetWidth / container.offsetHeight;
    welcomeCamera.updateProjectionMatrix();
    welcomeRenderer.setSize(container.offsetWidth, container.offsetHeight);
}

function closeWelcomePopup() {
    isWelcomeClosed = true;
    
    // Memory rule REMOVED so it forgets you closed it!
    
    const overlay = document.getElementById('welcome-popup-overlay');
    if (overlay) overlay.classList.remove('active');
    
    // Unlock background scrolling
    document.body.style.overflow = '';

    // Clean up Three.js to free up browser memory
    if (welcomeAnimationId) cancelAnimationFrame(welcomeAnimationId);
    window.removeEventListener('resize', resizeWelcomeCanvas);
    
    // Wait for the CSS fade-out transition to finish, then nuke the canvas
    setTimeout(() => {
        const container = document.getElementById('welcome-3d-canvas');
        if (container) container.innerHTML = '';
        if (welcomeRenderer) welcomeRenderer.dispose();
    }, 600);
}

// Trigger the popup slightly after your global loader finishes
window.addEventListener('load', () => {
    setTimeout(initWelcomePopup, 4000); // 3.5s for loader + 0.5s breathing room
});
/* ==========================================================================
   TEAM ARCHITECTS 3D BACKGROUND ENGINE
   ========================================================================== */
let teamScene, teamCamera, teamRenderer, teamNetworkGroup;
let isTeam3DInitialized = false;
let teamAnimId;

function initTeam3D() {
    const container = document.getElementById('team-3d-canvas');
    if (!container || typeof THREE === 'undefined' || isTeam3DInitialized) return;

    teamScene = new THREE.Scene();
    
    // Add a deep AMOLED fog so the network fades gracefully into the background
    teamScene.fog = new THREE.FogExp2(0x020617, 0.04); 

    teamCamera = new THREE.PerspectiveCamera(60, container.offsetWidth / container.offsetHeight, 0.1, 100);
    teamCamera.position.z = 15;

    teamRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    teamRenderer.setSize(container.offsetWidth, container.offsetHeight);
    teamRenderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(teamRenderer.domElement);

    teamNetworkGroup = new THREE.Group();
    
    // Create floating architect "nodes" and connect them
    const particleCount = 150;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const nodes = [];

    for (let i = 0; i < particleCount; i++) {
        const x = (Math.random() - 0.5) * 40;
        const y = (Math.random() - 0.5) * 40;
        const z = (Math.random() - 0.5) * 20;
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        nodes.push(new THREE.Vector3(x, y, z));
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    // Glowy particles
    const material = new THREE.PointsMaterial({
        color: 0x8b5cf6, // Deep purple
        size: 0.15,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
    });

    const particles = new THREE.Points(geometry, material);
    teamNetworkGroup.add(particles);

    // Draw connecting lines between close nodes
    const lineMat = new THREE.LineBasicMaterial({
        color: 0x3b82f6, // Blue
        transparent: true,
        opacity: 0.15,
        blending: THREE.AdditiveBlending
    });

    const lineGeo = new THREE.BufferGeometry();
    const linePositions = [];

    for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
            const dist = nodes[i].distanceTo(nodes[j]);
            if (dist < 5) {
                linePositions.push(
                    nodes[i].x, nodes[i].y, nodes[i].z,
                    nodes[j].x, nodes[j].y, nodes[j].z
                );
            }
        }
    }

    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    teamNetworkGroup.add(lines);

    teamScene.add(teamNetworkGroup);

    // Interactive Mouse Tracking
    let targetX = 0;
    let targetY = 0;
    container.addEventListener('mousemove', (e) => {
        const rect = container.getBoundingClientRect();
        targetX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        targetY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    });

    function animate() {
        teamAnimId = requestAnimationFrame(animate);
        
        // Slow rotation of the entire network
        teamNetworkGroup.rotation.y += 0.001;
        teamNetworkGroup.rotation.x += 0.0005;

        // Parallax easing based on mouse
        teamCamera.position.x += (targetX * 2 - teamCamera.position.x) * 0.02;
        teamCamera.position.y += (targetY * 2 - teamCamera.position.y) * 0.02;
        teamCamera.lookAt(teamScene.position);

        teamRenderer.render(teamScene, teamCamera);
    }
    
    animate();
    isTeam3DInitialized = true;

    window.addEventListener('resize', () => {
        if (!container.offsetParent) return; // Prevent sizing errors if hidden
        teamCamera.aspect = container.offsetWidth / container.offsetHeight;
        teamCamera.updateProjectionMatrix();
        teamRenderer.setSize(container.offsetWidth, container.offsetHeight);
    });
  }
  /* ==========================================================================
   SUPPORT DESK 3D ENGINE & LOGIC
   ========================================================================== */
let supportScene, supportCamera, supportRenderer, anomalyGroup;
let isSupport3DInitialized = false;

function initSupport3D() {
    const container = document.getElementById('support-3d-canvas');
    if (!container || typeof THREE === 'undefined' || isSupport3DInitialized) return;

    supportScene = new THREE.Scene();
    supportScene.fog = new THREE.FogExp2(0x0b1120, 0.04);

    supportCamera = new THREE.PerspectiveCamera(60, container.offsetWidth / container.offsetHeight, 0.1, 100);
    supportCamera.position.z = 12;

    supportRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    supportRenderer.setSize(container.offsetWidth, container.offsetHeight);
    supportRenderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(supportRenderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    supportScene.add(ambientLight);
    
    const redLight = new THREE.PointLight(0xef4444, 3, 20);
    redLight.position.set(0, 0, 5);
    supportScene.add(redLight);

    anomalyGroup = new THREE.Group();

    // The Glitching Core
    const coreGeo = new THREE.IcosahedronGeometry(2, 1);
    const coreMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        wireframe: true,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.6
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    anomalyGroup.add(core);

    // Floating Data Shards
    const particleCount = 200;
    const particleGeo = new THREE.BufferGeometry();
    const particlePos = new Float32Array(particleCount * 3);
    
    for(let i=0; i<particleCount * 3; i++) {
        particlePos[i] = (Math.random() - 0.5) * 25;
    }
    
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
    const particleMat = new THREE.PointsMaterial({
        color: 0xfca5a5,
        size: 0.1,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
    });
    const shards = new THREE.Points(particleGeo, particleMat);
    anomalyGroup.add(shards);

    supportScene.add(anomalyGroup);

    // Glitch Animation Loop
    let time = 0;
    function animateSupport() {
        requestAnimationFrame(animateSupport);
        time += 0.02;

        // Base rotation
        anomalyGroup.rotation.y += 0.002;
        anomalyGroup.rotation.x += 0.001;

        // Random Glitch Effect
        if (Math.random() > 0.98) {
            core.scale.setScalar(1 + Math.random() * 0.3);
            core.rotation.z += Math.random() * 0.2;
            redLight.intensity = 1 + Math.random() * 5;
        } else {
            core.scale.lerp(new THREE.Vector3(1, 1, 1), 0.1);
            redLight.intensity += (3 - redLight.intensity) * 0.1;
        }

        shards.rotation.y -= 0.003;
        supportRenderer.render(supportScene, supportCamera);
    }
    
    animateSupport();
    isSupport3DInitialized = true;

    window.addEventListener('resize', () => {
        if (!container.offsetParent) return;
        supportCamera.aspect = container.offsetWidth / container.offsetHeight;
        supportCamera.updateProjectionMatrix();
        supportRenderer.setSize(container.offsetWidth, container.offsetHeight);
    });
}

function updateSeverityUI(radio) {
    // Triggers GSAP pop effect on the active box
    if (typeof gsap !== 'undefined') {
        const activeBox = radio.nextElementSibling;
        gsap.fromTo(activeBox, { scale: 0.9 }, { scale: 1.05, duration: 0.4, ease: "back.out(1.5)" });
    }
}

/* ==========================================================================
   SUPPORT DESK: END-TO-END BUG LOGGING & EMAIL NOTIFICATIONS
   ========================================================================== */
async function submitBugReport(e) {
    e.preventDefault();
    const btn = document.querySelector('.glitch-btn');
    
    if (typeof gsap !== 'undefined') {
        gsap.to(btn, { x: 5, duration: 0.05, yoyo: true, repeat: 5 });
    }

    showLoader();
    const bugType = document.getElementById('bug-type').value;
    const bugDesc = document.getElementById('bug-desc').value;
    const severity = document.querySelector('input[name="bug-severity"]:checked').value;
    
    const userEmail = currentUser ? currentUser.email : 'anonymous@city.com';
    const userName = currentUser && currentUser.name ? currentUser.name : 'Citizen';
    const newBugId = 'BUG-' + Math.floor(Math.random() * 90000 + 10000);

    const bugPayload = {
        id: newBugId,
        type: bugType,
        description: bugDesc,
        severity: severity,
        reporter_email: userEmail,
        reporter_name: userName,
        status: 'Unresolved',
        created_at: new Date().toISOString()
    };

    try {
        if (supabaseClient) {
            await supabaseClient.from('bug_reports').insert([bugPayload]);
            
            if(typeof logAudit === 'function' && currentUser) {
                await logAudit('BUG_REPORTED', `Reported a ${severity} severity ${bugType} bug (ID: ${newBugId}).`);
            }
        }

        // 📧 SEND "TICKET RECEIVED" EMAIL TO USER
        if (userEmail !== 'anonymous@city.com') {
            dispatchEmail(
              userEmail, 
              userName, 
              "Diagnostic Report Received 🛠️", 
              `Your system anomaly report (${bugType}) has been logged successfully. Our engineering team is currently reviewing the grid. Your Tracking ID is: ${newBugId}. We will notify you once it is resolved.`
            );
        }

        showToast("ANOMALY LOGGED. Engineering team notified.", "danger", "🛠️");
        e.target.reset();
        clearBugMedia();
        // e.target.reset();
        
        // Reset UI
        document.querySelector('input[value="Low"]').checked = true;
        updateSeverityUI(document.querySelector('input[value="Low"]'));

        // Refresh admin view dynamically if it's open
        if(document.getElementById('view-admin').classList.contains('active')) {
            await renderAdminBugs();
        }

    } catch (err) {
        console.error(err);
        showToast("Transmission Failed. Connection Error.", "warning", "⚠️");
    } finally {
        hideLoader();
    }
}

/* ==========================================================================
   ADMIN: FETCH & RENDER BUGS
   ========================================================================== */
/* ==========================================================================
   ADMIN: FETCH & RENDER BUGS (UPGRADED UI)
   ========================================================================== */
async function renderAdminBugs() {
    const bugList = document.getElementById('admin-bug-list');
    const bugCount = document.getElementById('admin-bug-count');
    if(!bugList || !supabaseClient) return;

    try {
        const { data: bugs, error } = await supabaseClient
            .from('bug_reports')
            .select('*')
            .order('status', { ascending: false }) // Puts Unresolved at the top
            .order('created_at', { ascending: false });
            
        if(error) throw error;

        if(!bugs || bugs.length === 0) {
            bugList.innerHTML = '<p class="text-muted text-center" style="padding: 2rem;">No system anomalies reported. The grid is stable.</p>';
            if(bugCount) bugCount.innerText = "0 Unresolved";
            return;
        }

        const unresolvedCount = bugs.filter(b => b.status === 'Unresolved').length;
        if(bugCount) bugCount.innerText = `${unresolvedCount} Unresolved`;

        bugList.innerHTML = bugs.map(bug => `
            <div class="bug-admin-card ${bug.status === 'Resolved' ? 'resolved' : 'unresolved'}" id="bug-card-${bug.id}">
                
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 0.5rem;">
                    <span class="badge ${bug.severity === 'High' ? 'badge-high' : 'badge-medium'}">${bug.severity} Impact</span>
                    <span class="text-xs text-muted" style="font-family: monospace;">🕒 ${new Date(bug.created_at).toLocaleString()}</span>
                </div>
                
                <h4 style="color: ${bug.status === 'Resolved' ? 'var(--success)' : 'var(--danger)'}; margin-bottom: 0.25rem; font-size: 1.1rem; line-height: 1.3;">
                    [${bug.type}] ID: ${bug.id}
                </h4>
                
                <p class="text-sm text-muted" style="margin-bottom: 1rem; line-height: 1.5; white-space: pre-wrap;">${bug.description}</p>
                
                ${bug.media ? `<img src="${bug.media}" style="width: 100%; max-height: 200px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); margin-bottom: 1rem; cursor: pointer;" onclick="window.open('${bug.media}', '_blank')">` : ''}
                <div style="display:flex; justify-content:space-between; align-items:center; border-top: 1px solid rgba(150,150,150,0.2); padding-top: 1rem;">
                    <span class="text-xs font-monospace text-muted">👤 Reporter: ${bug.reporter_name}</span>
                    
                    <div style="display: flex; gap: 0.5rem;">
                        ${bug.status === 'Unresolved' 
                            ? `
                            <button class="btn btn-outline text-xs ripple-element" style="border-color: #f59e0b; color: #f59e0b; border-radius: 50px; padding: 0.4rem 0.8rem;" onclick="alert('Issue marked as Pending Review in local state.')">⏳ Pending</button>
                            <button class="btn btn-outline text-xs ripple-element" style="border-color: #10b981; color: #10b981; border-radius: 50px; padding: 0.4rem 0.8rem;" onclick="resolveAdminBug('${bug.id}', '${bug.reporter_email}', '${bug.reporter_name}')">✅ Resolve & Notify</button>
                            ` 
                            : `<span class="badge badge-low" style="background: transparent; color: #10b981; border: 1px solid #10b981;">✅ Resolved</span>`
                        }
                    </div>
                </div>
            </div>
        `).join('');

    } catch(e) {
        console.error("Error fetching bugs", e);
        bugList.innerHTML = '<p class="text-muted text-center" style="color: var(--danger);">Failed to load diagnostics from database.</p>';
    }
}

/* ==========================================================================
   ADMIN: RESOLVE BUG & SEND EMAIL
   ========================================================================== */
async function resolveAdminBug(bugId, userEmail, userName) {
    if(!supabaseClient) return;
    
    // Animate the button click specifically
    const card = document.getElementById(`bug-card-${bugId}`);
    if (card && typeof gsap !== 'undefined') {
        gsap.to(card, { scale: 0.98, duration: 0.1, yoyo: true, repeat: 1 });
    }
    
    showLoader();
    try {
        // 1. Update Database
        const { error } = await supabaseClient.from('bug_reports').update({status: 'Resolved'}).eq('id', bugId);
        if (error) throw error;
        
        if(typeof logAudit === 'function' && currentUser) {
            await logAudit('BUG_RESOLVED', `Resolved bug report ${bugId}.`);
        }

        // 2. 📧 SEND "TICKET RESOLVED" EMAIL TO USER
        if(userEmail && userEmail !== 'anonymous@city.com') {
            dispatchEmail(
              userEmail, 
              userName, 
              "Diagnostic Resolved ✅", 
              `Good news! Your reported anomaly (${bugId}) has been successfully patched by the engineering team. Thank you for keeping the CiviSync grid stable!`
            );
        }

        // 3. UI Updates
        showToast("Anomaly resolved and user notified via email!", "success", "✅");
        
        // Beautiful GSAP morph into resolved state before re-rendering
        if (card && typeof gsap !== 'undefined') {
            gsap.to(card, {
                borderLeftColor: '#10b981', 
                backgroundColor: 'rgba(16, 185, 129, 0.05)', 
                opacity: 0.5,
                x: 0,
                duration: 0.6,
                onComplete: async () => {
                    await renderAdminBugs();
                }
            });
        } else {
            await renderAdminBugs();
        }

    } catch(e) {
        console.error(e);
        showToast("Failed to resolve anomaly.", "danger", "❌");
    } finally {
        hideLoader();
    }
}
/* ==========================================================================
   PROFILE: RENDER DYNAMIC USER DATA
   ========================================================================== */
async function renderProfile() {
    if (!currentUser) return;
    
    document.getElementById('prof-name').innerText = currentUser.name || "Citizen";
    document.getElementById('prof-email').innerText = currentUser.email || "";
    document.getElementById('prof-avatar').innerText = currentUser.name ? currentUser.name.charAt(0).toUpperCase() : "U";
    
    animateCounter('prof-trust-score', currentUser.points || 0);

    // 👇 ADD THIS GPS BLOCK 👇
    const locEl = document.getElementById('prof-location');
    if (locEl) {
        locEl.innerText = "📍 Acquiring GPS Lock...";
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => { locEl.innerText = `📍 Lat: ${pos.coords.latitude.toFixed(4)}, Lng: ${pos.coords.longitude.toFixed(4)}`; },
                (err) => { locEl.innerText = "📍 Location access denied."; }
            );
        } else {
            locEl.innerText = "📍 Location not supported.";
        }
    }
    // 👆 END GPS BLOCK 👆

    let db = await getDB();
    let myIssues = db.filter(i => i.reporter_email === currentUser.email);
    let resolvedIssues = myIssues.filter(i => i.status === 'resolved');

    animateCounter('prof-total-raised', myIssues.length);
    animateCounter('prof-total-resolved', resolvedIssues.length);

    const timelineContainer = document.querySelector('#ptab-timeline .timeline');
    if (timelineContainer) {
        if (myIssues.length === 0) {
            timelineContainer.innerHTML = '<p class="text-muted text-sm" style="padding: 1rem 0;">No issues reported yet on the grid.</p>';
        } else {
            timelineContainer.innerHTML = myIssues.sort((a,b) => new Date(b.created) - new Date(a.created)).map((iss, index) => {
                let isLatest = index === 0 ? 'live' : '';
                let statusBadgeClass = iss.status === 'resolved' ? 'badge-resolved' : 'badge-in-progress';
                return `
                <div class="timeline-item ${isLatest}" onclick="openModal('${iss.id}')" style="cursor:pointer; transition: all 0.2s;">
                    <div style="display:flex; justify-content:space-between;">
                        <strong>${iss.title}</strong>
                        <span class="badge ${statusBadgeClass}">${iss.status.toUpperCase()}</span>
                    </div>
                    <p class="text-xs text-muted mt-1">Assigned: ${iss.dept} | Priority: ${iss.priority.toUpperCase()}</p>
                    <span class="timeline-date">${new Date(iss.created).toLocaleDateString()}</span>
                </div>
                `;
            }).join('');
        }
    }
}
/* ==========================================================================
   🗣️ NEURAL TEXT-TO-SPEECH (TTS) ENGINE
   ========================================================================== */
const synth = window.speechSynthesis;
let ttsVoices = [];
let isSpeaking = false;
let isPaused = false;

function initTTS() {
    if (!synth) {
        console.warn("SpeechSynthesis API not supported in this browser.");
        return;
    }

    const populateVoices = () => {
        ttsVoices = synth.getVoices();
        const voiceSelect = document.getElementById('tts-voice-select');
        if (!voiceSelect) return;
        
        voiceSelect.innerHTML = '';
        ttsVoices.forEach((voice, i) => {
            // THE FIX: Expanded filter to include Hindi ('hi') and English ('en')
            if(voice.lang.includes('en') || voice.lang.includes('hi')) {
                const option = document.createElement('option');
                option.textContent = `${voice.name} (${voice.lang})`;
                option.value = i;
                voiceSelect.appendChild(option);
            }
        });
    };

    populateVoices();
    if (speechSynthesis.onvoiceschanged !== undefined) {
        speechSynthesis.onvoiceschanged = populateVoices;
    }
}

// Initialize slightly after main load
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(initTTS, 2500); 
});

function openTTSWidget() {
    const widget = document.getElementById('tts-widget');
    const trigger = document.getElementById('tts-trigger');
    
    if(widget) {
        widget.classList.remove('hidden');
        if(typeof gsap !== 'undefined') {
            gsap.fromTo(widget, 
                { opacity: 0, scale: 0.8, y: 50 }, 
                { opacity: 1, scale: 1, y: 0, duration: 0.5, ease: "back.out(1.2)" }
            );
        }
    }
    if(trigger) {
        trigger.style.transform = "scale(0)";
        setTimeout(() => trigger.classList.add('hidden'), 300);
    }
}

function closeTTSWidget() {
    const widget = document.getElementById('tts-widget');
    const trigger = document.getElementById('tts-trigger');
    
    if(widget) {
        if(typeof gsap !== 'undefined') {
            gsap.to(widget, {
                opacity: 0, scale: 0.8, y: 50, duration: 0.3, ease: "power2.in",
                onComplete: () => widget.classList.add('hidden')
            });
        } else {
            widget.classList.add('hidden');
        }
    }
    if(trigger) {
        trigger.classList.remove('hidden');
        setTimeout(() => trigger.style.transform = "scale(1) translateY(0)", 50);
    }
}

// Smart Extraction: Grabs readable text from the currently visible page
function getActivePageText() {
    const activeView = document.querySelector('.view.active');
    if(!activeView) return "Awaiting data. No active grid content detected.";

    // Clone node to manipulate without affecting real UI
    const clone = activeView.cloneNode(true);
    
    // Nuke irrelevant/hidden elements so the bot doesn't read code
    const hiddenElements = clone.querySelectorAll('.hidden, script, style, .bot-avatar-canvas, .support-premium-card form');
    hiddenElements.forEach(el => el.remove());

    let text = clone.innerText || clone.textContent;
    text = text.replace(/\s+/g, ' ').trim(); // Clean excessive whitespace
    
    return `System initializing page readout... ` + text;
}

function startGlobalTTS() {
    if (synth.speaking && isPaused) {
        synth.resume();
        isPaused = false;
        updateTTSUI(true);
        showToast("Audio Uplink Resumed.", "success", "▶️");
        return;
    }

    if (synth.speaking) synth.cancel(); // Restart if already playing

    const textToRead = getActivePageText();
    if (!textToRead) return showToast("No readable text found.", "warning", "⚠️");

    const utterThis = new SpeechSynthesisUtterance(textToRead);
    
    const voiceSelect = document.getElementById('tts-voice-select');
    if (voiceSelect && ttsVoices.length > 0) {
        utterThis.voice = ttsVoices[voiceSelect.value];
    }

    // Slightly adjust pitch to make it sound a bit more "AI"
    utterThis.pitch = 1.1; 
    utterThis.rate = 1.0; 

    utterThis.onstart = () => {
        isSpeaking = true;
        isPaused = false;
        updateTTSUI(true);
        showToast("Neural Audio Uplink Active.", "success", "🔊");
    };

    utterThis.onend = () => {
        isSpeaking = false;
        isPaused = false;
        updateTTSUI(false);
        showToast("Readout Complete.", "primary", "✅");
    };

    utterThis.onerror = () => {
        isSpeaking = false;
        isPaused = false;
        updateTTSUI(false);
    };

    synth.speak(utterThis);
}

function pauseGlobalTTS() {
    if (synth.speaking && !isPaused) {
        synth.pause();
        isPaused = true;
        updateTTSUI(false);
        showToast("Audio Uplink Paused.", "warning", "⏸️");
    }
}

function stopGlobalTTS() {
    if (synth.speaking) {
        synth.cancel();
        isSpeaking = false;
        isPaused = false;
        updateTTSUI(false);
        showToast("Audio Uplink Terminated.", "danger", "⏹️");
    }
}

function updateTTSUI(speaking) {
    const playBtn = document.getElementById('tts-play');
    const visualizer = document.getElementById('tts-visualizer');
    
    if(speaking) {
        if(playBtn) playBtn.classList.add('active');
        if(visualizer) visualizer.classList.add('speaking');
    } else {
        if(playBtn) playBtn.classList.remove('active');
        if(visualizer) visualizer.classList.remove('speaking');
    }
}

// Hook into existing navigation so the TTS stops reading if you change pages
const originalNavigateTTS = window.navigate;
window.navigate = async function(viewId) {
    stopGlobalTTS(); 
    if(originalNavigateTTS) await originalNavigateTTS(viewId);
};
let currentBugMediaBase64 = null;

function handleBugMediaUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    // Optional: Size limit warning (e.g., 5MB)
    if (file.size > 5 * 1024 * 1024) {
        return showToast("File too large. Please keep media under 5MB.", "warning", "⚠️");
    }

    const reader = new FileReader();
    reader.onload = function(event) {
        // We use a canvas to compress the image slightly so it doesn't overload Supabase
        const img = new Image();
        img.onload = function() {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const scaleSize = 800 / img.width; // Compress to 800px width
            canvas.width = 800;
            canvas.height = img.height * scaleSize;
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            
            currentBugMediaBase64 = canvas.toDataURL('image/jpeg', 0.6);
            
            // Update UI
            document.getElementById('bug-upload-zone').classList.add('hidden');
            const previewZone = document.getElementById('bug-preview-zone');
            document.getElementById('bug-media-preview-img').src = currentBugMediaBase64;
            previewZone.classList.remove('hidden');

            // GSAP pop animation
            if (typeof gsap !== 'undefined') {
                gsap.fromTo(previewZone, { scale: 0.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: "back.out(1.5)" });
            }
        }
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
}

function clearBugMedia() {
    currentBugMediaBase64 = null;
    document.getElementById('bug-media-file').value = '';
    
    const previewZone = document.getElementById('bug-preview-zone');
    const uploadZone = document.getElementById('bug-upload-zone');

    if (typeof gsap !== 'undefined') {
        gsap.to(previewZone, { scale: 0.9, opacity: 0, duration: 0.2, onComplete: () => {
            previewZone.classList.add('hidden');
            uploadZone.classList.remove('hidden');
            gsap.fromTo(uploadZone, { y: -10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3 });
        }});
    } else {
        previewZone.classList.add('hidden');
        uploadZone.classList.remove('hidden');
    }
}