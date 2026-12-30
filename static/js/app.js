const BASE_URL = "http://localhost:5000";

document.addEventListener("DOMContentLoaded", function () {

  const themeBtn         = document.getElementById("theme-toggle");
  const themeIcon        = document.getElementById("theme-icon");
  const urlInput         = document.getElementById("url-input");
  const clearBtn         = document.getElementById("clear-btn");
  const pasteBtn         = document.getElementById("paste-btn");
  const downloadBtn      = document.getElementById("download-btn");
  const errorMsg         = document.getElementById("error-msg");
  const resultArea       = document.getElementById("result-area");
  const resTitle         = document.getElementById("res-title");
  const resThumb         = document.getElementById("res-thumb");
  const resLink          = document.getElementById("res-link");
  const authBtn          = document.getElementById("auth-btn");
  const userDisplay      = document.getElementById("user-display");
  const loginHint        = document.getElementById("login-hint");
  const confirmLoginBtn  = document.getElementById("confirm-login");
  const historySection   = document.getElementById("history-section");
  const historyBody      = document.getElementById("history-table-body");
  const clearHistoryBtn  = document.getElementById("clear-history");
  const cancelLogoutBtn  = document.getElementById("cancel-logout-btn");
  const confirmLogoutBtn = document.getElementById("confirm-logout-btn");

  const progressContainer = document.getElementById("progress-container");
  const progressStatus    = document.getElementById("progress-status");
  const progressPercent   = document.getElementById("progress-percent");
  const progressBarFill   = document.getElementById("progress-bar-fill");
  const progressSpeed     = document.getElementById("progress-speed");
  const progressEta       = document.getElementById("progress-eta");
  const progressSize      = document.getElementById("progress-size");

  const profileAvatarPreview = document.getElementById("profile-avatar-preview");
  const avatarFileInput      = document.getElementById("avatar-file-input");
  const profileUsernameInput = document.getElementById("profile-username-input");
  const saveProfileNameBtn   = document.getElementById("save-profile-name-btn");
  const profileEmailDisplay  = document.getElementById("profile-email-display");
  const profileHistoryList   = document.getElementById("profile-history-list");
  const navAvatar            = document.getElementById("nav-avatar");
  const navUsername          = document.getElementById("nav-username");
  const closeProfileBtn      = document.getElementById("close-profile-btn");

  const addToPlaylistBtn      = document.getElementById("add-to-playlist-btn");
  const playlistSelector      = document.getElementById("playlist-selector-dropdown");
  const playlistSelect        = document.getElementById("playlist-select");
  const newPlaylistInput      = document.getElementById("new-playlist-input");
  const confirmAddPlaylistBtn = document.getElementById("confirm-add-playlist-btn");
  const collectionsContainer  = document.getElementById("collections-container");

  const qrShareBtn      = document.getElementById("qr-share-btn");
  const qrCodeContainer = document.getElementById("qr-code-container");
  const qrCodeImg       = document.getElementById("qr-code-img");
  const skeletonLoader  = document.getElementById("skeleton-loader");

  const navEl               = document.querySelector("nav");
  const heroOrbA             = document.querySelector(".hero-orb-a");
  const heroOrbB             = document.querySelector(".hero-orb-b");
  const disclaimerModal      = document.getElementById("disclaimer-modal");
  const disclaimerAgreeBtn   = document.getElementById("disclaimer-agree-btn");
  const disclaimerBanner     = document.getElementById("disclaimer-banner");
  const disclaimerBannerClose = document.getElementById("disclaimer-banner-close");

  /* ── Nav scroll state (Apple-style floating capsule) ── */
  if (navEl) {
    const onNavScroll = () => navEl.classList.toggle("scrolled", window.scrollY > 24);
    onNavScroll();
    window.addEventListener("scroll", onNavScroll, { passive: true });
  }

  /* ── Hero decorative orb parallax ── */
  if (heroOrbA && heroOrbB && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.addEventListener("scroll", () => {
      const y = window.scrollY;
      heroOrbA.style.transform = `translateX(-62%) translateY(${y * 0.18}px)`;
      heroOrbB.style.transform = `translateX(10%) translateY(${y * 0.1}px)`;
    }, { passive: true });
  }

  /* ── First-visit educational / fair-use disclaimer ── */
  const lockBodyScroll = () => {
    if (document.body.classList.contains("modal-open")) return;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    document.body.classList.add("modal-open");
  };
  const unlockBodyScroll = () => {
    document.body.classList.remove("modal-open");
    document.body.style.paddingRight = "";
  };

  const openModalById = (id) => {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add("active");
    lockBodyScroll();
    let o = document.getElementById("custom-modal-overlay");
    if (!o) {
      o = document.createElement("div");
      o.id = "custom-modal-overlay";
      o.className = "modal-overlay-custom";
      document.body.appendChild(o);
      o.addEventListener("click", () => closeActiveModals());
    }
    setTimeout(() => o.classList.add("active"), 10);
  };

  if (disclaimerModal && localStorage.getItem("flashdl_disclaimer_ack") !== "true") {
    setTimeout(() => openModalById("disclaimer-modal"), 500);
  }
  if (disclaimerAgreeBtn) {
    disclaimerAgreeBtn.addEventListener("click", () => {
      localStorage.setItem("flashdl_disclaimer_ack", "true");
      closeActiveModals();
    });
  }

  if (disclaimerBanner && sessionStorage.getItem("flashdl_banner_dismissed") !== "true") {
    disclaimerBanner.classList.remove("hidden");
  }
  if (disclaimerBannerClose) {
    disclaimerBannerClose.addEventListener("click", () => {
      sessionStorage.setItem("flashdl_banner_dismissed", "true");
      disclaimerBanner.classList.add("hidden");
    });
  }

  let activeEventSource = null;
  let activeDownloadUrl = null;
  let lastExtractedData = null;

  const platformIcons = {
    reddit:'reddit', tiktok:'music_note', pinterest:'push_pin',
    facebook:'facebook', threads:'alternate_email', linkedin:'work',
    x:'tag', generic:'language'
  };
  const platformColors = {
    reddit:'#ff4500', tiktok:'#000000', pinterest:'#e60023',
    facebook:'#1877f2', threads:'#000000', linkedin:'#0a66c2',
    x:'#000000', generic:'var(--primary-color)'
  };

  const toggleClearBtn = () => {
    clearBtn.style.display = urlInput.value.trim().length > 0 ? "block" : "none";
  };
  urlInput.addEventListener("input", toggleClearBtn);
  clearBtn.addEventListener("click", () => { urlInput.value = ""; clearBtn.style.display = "none"; urlInput.focus(); });

  pasteBtn.addEventListener("click", async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t && t.trim().length > 0) {
        urlInput.value = t.trim(); toggleClearBtn();
        pasteBtn.classList.add("pulse-success");
        setTimeout(() => pasteBtn.classList.remove("pulse-success"), 1000);
      } else { alert("Clipboard is empty."); }
    } catch { urlInput.focus(); alert("Please paste using Ctrl+V / Cmd+V."); }
  });

  const buildProcessUrl = () => {
    if (!lastExtractedData) return '';
    if (lastExtractedData.contentType === 'image')
      return `${BASE_URL}/process_merge?url=${encodeURIComponent(lastExtractedData.url)}`;
    return `${BASE_URL}/process_merge?url=${encodeURIComponent(lastExtractedData.url)}&format=mp4`;
  };
  const updateQR = () => {
    const u = buildProcessUrl();
    if (u) qrCodeImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(u)}`;
  };
  qrShareBtn.addEventListener("click", () => {
    if (qrCodeContainer.style.display === "none") { updateQR(); qrCodeContainer.style.display = "block"; }
    else qrCodeContainer.style.display = "none";
  });

  const urlParams = new URLSearchParams(window.location.search);
  const queryUrl = urlParams.get('url');
  if (queryUrl) { urlInput.value = decodeURIComponent(queryUrl); toggleClearBtn(); setTimeout(() => downloadBtn.click(), 600); }

  window.addEventListener('offline', () => {
    if (activeEventSource) {
      document.getElementById("pulse-indicator").style.backgroundColor = "#eab308";
      progressStatus.innerText = "Network dropped! Resuming when signal returns...";
      progressStatus.style.color = "#eab308";
      progressBarFill.style.background = "linear-gradient(90deg,#eab308,#ca8a04)";
    }
  });
  window.addEventListener('online', () => {
    if (activeEventSource && activeDownloadUrl) {
      document.getElementById("pulse-indicator").style.backgroundColor = "var(--primary-color)";
      progressStatus.innerText = "Signal restored! Re-starting...";
      progressStatus.style.color = "var(--text-main)";
      progressBarFill.style.background = "linear-gradient(90deg,#2563eb,#3b82f6)";
      activeEventSource.close(); startSSEStream(activeDownloadUrl);
    }
  });

  document.querySelectorAll(".faq-question").forEach(q => {
    q.addEventListener("click", () => {
      const item = q.parentElement; const was = item.classList.contains("active");
      document.querySelectorAll(".faq-item").forEach(i => i.classList.remove("active"));
      if (!was) item.classList.add("active");
    });
  });

  if (localStorage.getItem("theme") === "light") { document.documentElement.classList.remove("dark"); themeIcon.innerText = "light_mode"; }
  else { document.documentElement.classList.add("dark"); themeIcon.innerText = "dark_mode"; }
  themeBtn.addEventListener("click", () => {
    const d = document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", !d);
    localStorage.setItem("theme", d ? "light" : "dark");
    themeIcon.innerText = d ? "light_mode" : "dark_mode";
  });

  if ("IntersectionObserver" in window) {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e, i) => { if (e.isIntersecting) { setTimeout(() => e.target.classList.add("in-view"), i * 80); obs.unobserve(e.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    document.querySelectorAll(".content-block").forEach(el => { el.classList.add("reveal"); obs.observe(el); });
  }

  document.querySelectorAll(".modal-trigger").forEach(t => {
    t.addEventListener("click", (e) => {
      e.preventDefault();
      const m = document.getElementById(t.getAttribute("href").replace("#", ""));
      if (!m) return;
      openModalById(m.id);
    });
  });
  const closeActiveModals = () => {
    document.querySelectorAll(".modal").forEach(m => m.classList.remove("active"));
    unlockBodyScroll();
    const o = document.getElementById("custom-modal-overlay"); if (o) o.classList.remove("active");
  };
  if (closeProfileBtn) closeProfileBtn.addEventListener("click", closeActiveModals);

  const updateUI = () => {
    const lg = localStorage.getItem("userLoggedIn") === "true";
    authBtn.style.display = lg ? "none" : "inline-flex";
    userDisplay.style.display = lg ? "flex" : "none";
    historySection.style.display = lg ? "block" : "none";
    loginHint.style.display = lg ? "none" : "block";
    if (lg) {
      const em = localStorage.getItem("userEmail") || "user@example.com";
      const un = localStorage.getItem("profile_username") || em.split("@")[0];
      const av = localStorage.getItem("profile_avatar") || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(em)}`;
      navUsername.innerText = un; navAvatar.src = av; profileAvatarPreview.src = av;
      profileUsernameInput.value = un; profileEmailDisplay.innerText = em;
      renderHistory(); renderProfileHistory(); renderCollections();
    }
  };
  confirmLoginBtn.addEventListener("click", () => {
    const em = document.getElementById("email").value.trim();
    const er = document.getElementById("login-validation-error");
    if (!em) { er.innerText = "Please provide an email."; er.style.display = "block"; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { er.innerText = "Invalid email format."; er.style.display = "block"; return; }
    er.style.display = "none";
    const k = `profile_data_${em.toLowerCase()}`;
    let p = JSON.parse(localStorage.getItem(k));
    if (!p) { const b = em.split("@")[0]; p = { username: b.charAt(0).toUpperCase() + b.slice(1), avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(em)}` }; localStorage.setItem(k, JSON.stringify(p)); }
    localStorage.setItem("userLoggedIn", "true"); localStorage.setItem("userEmail", em);
    localStorage.setItem("profile_username", p.username); localStorage.setItem("profile_avatar", p.avatar);
    closeActiveModals(); updateUI();
  });
  cancelLogoutBtn.addEventListener("click", closeActiveModals);
  confirmLogoutBtn.addEventListener("click", () => { ["userLoggedIn","userEmail","profile_username","profile_avatar"].forEach(k => localStorage.removeItem(k)); closeActiveModals(); updateUI(); });
  profileUsernameInput.addEventListener("input", () => { saveProfileNameBtn.style.display = "inline-block"; });
  saveProfileNameBtn.addEventListener("click", () => {
    const n = profileUsernameInput.value.trim(); if (!n) return;
    localStorage.setItem("profile_username", n);
    const em = localStorage.getItem("userEmail"); if (em) { const k = `profile_data_${em.toLowerCase()}`; let p = JSON.parse(localStorage.getItem(k)) || {}; p.username = n; localStorage.setItem(k, JSON.stringify(p)); }
    saveProfileNameBtn.style.display = "none"; updateUI();
  });
  avatarFileInput.addEventListener("change", (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 2*1024*1024) { alert("Avatar must be under 2MB."); return; }
    const r = new FileReader();
    r.onload = (ev) => { const b = ev.target.result; localStorage.setItem("profile_avatar", b); const em = localStorage.getItem("userEmail"); if (em) { const k = `profile_data_${em.toLowerCase()}`; let p = JSON.parse(localStorage.getItem(k)) || {}; p.avatar = b; localStorage.setItem(k, JSON.stringify(p)); } updateUI(); };
    r.readAsDataURL(f);
  });

  const loadPlaylistSelect = () => {
    const pl = JSON.parse(localStorage.getItem("dl_playlists") || "{}");
    playlistSelect.innerHTML = Object.keys(pl).map(n => `<option value="${n}">${n}</option>`).join("") + `<option value="__new">-- Create New --</option>`;
  };
  addToPlaylistBtn.addEventListener("click", () => { if (localStorage.getItem("userLoggedIn") !== "true") { alert("Sign in to use playlists."); return; } playlistSelector.style.display = playlistSelector.style.display === "none" ? "block" : "none"; loadPlaylistSelect(); });
  playlistSelect.addEventListener("change", () => { newPlaylistInput.style.display = playlistSelect.value === "__new" ? "block" : "none"; if (playlistSelect.value === "__new") newPlaylistInput.focus(); });
  confirmAddPlaylistBtn.addEventListener("click", () => {
    let name = playlistSelect.value; if (name === "__new") name = newPlaylistInput.value.trim();
    if (!name) { alert("Enter a collection name."); return; }
    let pl = JSON.parse(localStorage.getItem("dl_playlists") || "{}"); if (!pl[name]) pl[name] = [];
    pl[name] = pl[name].filter(i => i.url !== lastExtractedData.url);
    pl[name].unshift({ title: lastExtractedData.title, thumb: lastExtractedData.thumb, url: lastExtractedData.url, date: new Date().toLocaleDateString() });
    localStorage.setItem("dl_playlists", JSON.stringify(pl));
    alert(`Saved to "${name}"!`); playlistSelector.style.display = "none"; newPlaylistInput.value = ""; updateUI();
  });
  const renderCollections = () => {
    if (!collectionsContainer) return;
    const pl = JSON.parse(localStorage.getItem("dl_playlists") || "{}"); const names = Object.keys(pl);
    if (!names.length) { collectionsContainer.innerHTML = `<div class="font-body-sm text-muted" style="padding:20px 0;text-align:center;">No collections yet.</div>`; return; }
    collectionsContainer.innerHTML = names.map(name => `<div style="margin-bottom:12px;border:1px solid var(--border-color);border-radius:12px;background:var(--bg-body);overflow:hidden;"><div style="padding:12px;background:var(--bg-secondary);display:flex;justify-content:space-between;align-items:center;"><span class="font-body-sm font-semibold" style="display:flex;align-items:center;gap:8px;"><i class="material-icons text-primary" style="font-size:18px;">folder_open</i> ${name} (${pl[name].length})</span><button class="delete-collection-btn btn-ghost" data-name="${name}" style="height:26px;line-height:24px;padding:0 8px;font-size:11px;">Delete</button></div><div style="padding:8px 12px;">${pl[name].map(i => `<div class="profile-history-item" style="margin-bottom:6px;padding:6px 8px;"><div class="profile-history-left"><img src="${i.thumb}" style="width:38px;height:26px;"><div class="truncate font-body-sm" style="max-width:180px;">${i.title}</div></div><button data-url="${i.url}" class="history-redownload btn-ghost" style="height:26px;line-height:24px;padding:0 8px;font-size:11px;">Fetch</button></div>`).join("")}</div></div>`).join("");
    collectionsContainer.querySelectorAll(".delete-collection-btn").forEach(b => b.addEventListener("click", (e) => { e.stopPropagation(); const n = b.dataset.name; if (confirm(`Delete "${n}"?`)) { let p = JSON.parse(localStorage.getItem("dl_playlists") || "{}"); delete p[n]; localStorage.setItem("dl_playlists", JSON.stringify(p)); updateUI(); } }));
    collectionsContainer.querySelectorAll(".history-redownload").forEach(b => b.addEventListener("click", () => { urlInput.value = b.dataset.url; closeActiveModals(); toggleClearBtn(); downloadBtn.click(); }));
  };

  const renderHistory = () => {
    const h = JSON.parse(localStorage.getItem("dl_history") || "[]");
    if (!h.length) {
      historyBody.innerHTML = `<div class="history-empty font-body-sm text-muted"><i class="material-icons">history</i>No downloads yet — your recent extractions will show up here.</div>`;
      return;
    }
    historyBody.innerHTML = h.map(i => `
      <div class="history-row">
        <img class="history-row-thumb" src="${i.thumb}" alt="" loading="lazy">
        <div class="history-row-info">
          <div class="history-row-title font-body-sm font-semibold truncate">${i.title}</div>
          <div class="history-row-date font-status-code text-muted">${i.date}</div>
        </div>
        <button data-url="${i.url}" class="history-redownload btn-ghost-outline font-label-caps">
          <i class="material-icons">refresh</i> Redownload
        </button>
      </div>
    `).join("");
    historyBody.querySelectorAll(".history-redownload").forEach(b => b.addEventListener("click", () => { urlInput.value = b.dataset.url; toggleClearBtn(); downloadBtn.click(); }));
  };
  const renderProfileHistory = () => {
    if (!profileHistoryList) return;
    const h = JSON.parse(localStorage.getItem("dl_history") || "[]");
    if (!h.length) { profileHistoryList.innerHTML = `<div class="font-body-sm text-muted" style="padding:24px 0;text-align:center;">No sessions recorded.</div>`; return; }
    profileHistoryList.innerHTML = h.slice(0, 5).map(i => `<div class="profile-history-item"><div class="profile-history-left"><img src="${i.thumb}" alt=""><div style="overflow:hidden;"><div class="font-body-sm font-semibold truncate" style="color:var(--text-main);margin-bottom:2px;">${i.title}</div><div class="font-status-code text-muted" style="font-size:11px;">${i.date}</div></div></div><button data-url="${i.url}" class="history-redownload btn-ghost" style="height:30px;line-height:28px;padding:0 10px;font-size:11px;">Fetch</button></div>`).join("");
    profileHistoryList.querySelectorAll(".history-redownload").forEach(b => b.addEventListener("click", () => { urlInput.value = b.dataset.url; closeActiveModals(); toggleClearBtn(); downloadBtn.click(); }));
  };
  clearHistoryBtn.addEventListener("click", () => { localStorage.removeItem("dl_history"); updateUI(); });

  const triggerDirectDownload = (dlUrl) => {
    const a = document.createElement("a"); a.href = dlUrl; a.setAttribute("download", ""); a.style.display = "none";
    document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 100);
  };

  const startSSEStream = (url) => {
    progressContainer.style.display = "block";
    progressStatus.innerText = "Initializing connection...";
    progressStatus.style.color = "var(--text-main)";
    progressBarFill.style.width = "0%"; progressPercent.innerText = "0%";
    progressSpeed.querySelector(".val").innerText = "0.0 MB/s";
    progressEta.querySelector(".val").innerText = "ETA: --:--";
    progressSize.querySelector(".val").innerText = "0 MB / 0 MB";

    activeDownloadUrl = url;
    activeEventSource = new EventSource(`${BASE_URL}/stream-download?url=${encodeURIComponent(url)}`);
    let sseErrorStreak = 0;

    activeEventSource.onmessage = (event) => {
      sseErrorStreak = 0;
      try {
        const s = JSON.parse(event.data);
        if (s.status === "downloading" || s.status === "processing") {
          progressStatus.innerText = s.msg || "Downloading...";
          progressBarFill.style.width = `${s.percent}%`;
          progressPercent.innerText = `${s.percent}%`;
        } else if (s.status === "completed") {
          activeEventSource.close(); activeEventSource = null;
          progressStatus.innerText = "Completed! Packaging download...";
          progressBarFill.style.width = "100%"; progressPercent.innerText = "100%";
          if (resLink) {
            resLink.href = `${BASE_URL}/download_media?filename=${encodeURIComponent(s.filename)}`;
            resLink.innerHTML = `<i class="material-icons" style="font-size:18px;">download</i> Save to Device`;
          }
          triggerDirectDownload(`${BASE_URL}/download_media?filename=${encodeURIComponent(s.filename)}`);
          setTimeout(() => { progressContainer.style.display = "none"; }, 3500);
        } else if (s.status === "error") {
          activeEventSource.close(); activeEventSource = null;
          progressContainer.style.display = "none";
          errorMsg.innerText = s.error || "Download failed.";
        }
      } catch (e) { console.error("SSE parse error:", e); }
    };

    activeEventSource.onerror = () => {
      sseErrorStreak += 1;
      if (sseErrorStreak >= 3) {
        if (activeEventSource) { activeEventSource.close(); activeEventSource = null; }
        progressContainer.style.display = "none";
        errorMsg.innerText = "Too many attempts — please wait a few seconds and try again.";
        return;
      }
      if (progressPercent.innerText !== "100%") {
        progressStatus.innerText = "Processing media on server...";
      }
    };
  };

  resLink.addEventListener("click", (e) => {
    if (activeEventSource) {
      e.preventDefault();
      progressContainer.scrollIntoView({ behavior: "smooth" });
    }
  });

  downloadBtn.addEventListener("click", async () => {
    const url = urlInput.value.trim();
    if (!url) { errorMsg.innerText = "Please paste a valid link first."; return; }

    errorMsg.innerText = "";
    resultArea.style.display = "none";
    progressContainer.style.display = "none";
    qrCodeContainer.style.display = "none";
    document.querySelectorAll(".platform-warning,.platform-badge").forEach(el => el.remove());

    skeletonLoader.style.display = "block";
    skeletonLoader.style.opacity = "1";
    urlInput.classList.add("input-processing");
    downloadBtn.disabled = true;
    downloadBtn.innerHTML = `Analyzing... <i class="material-icons" style="font-size:18px;animation:spin 1s infinite linear;">sync</i>`;

    try {
      const res = await fetch(`${BASE_URL}/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url })
      });
      const data = await res.json();

      if (data.not_supported) {
        skeletonLoader.style.display = "none";
        skeletonLoader.style.opacity = "0";
        errorMsg.innerHTML = `
          <div class="platform-blocked-msg">
            <i class="material-icons" style="font-size:20px;vertical-align:middle;margin-right:6px;">block</i>
            <span>${data.error}</span>
          </div>
        `;
        return;
      }

      if (!data.success) throw new Error(data.error || "Unable to extract info.");

      resTitle.innerText = data.title || "Media File";
      resThumb.src = data.thumbnail || "";

      const isImage = data.content_type === "image";
      resLink.href = isImage
        ? `${BASE_URL}/process_merge?url=${encodeURIComponent(url)}`
        : `${BASE_URL}/process_merge?url=${encodeURIComponent(url)}&format=mp4`;

      lastExtractedData = { title: data.title || "Media", thumb: data.thumbnail || "", url, contentType: data.content_type || "video" };

      skeletonLoader.style.opacity = "0";
      setTimeout(() => {
        skeletonLoader.style.display = "none";
        resultArea.style.display = "block";
        resultArea.style.opacity = "0";
        requestAnimationFrame(() => { resultArea.style.opacity = "1"; });

        if (data.platform) {
          const badge = document.createElement("div");
          badge.className = "platform-badge font-label-caps";
          const icon = platformIcons[data.platform] || "language";
          const color = platformColors[data.platform] || "var(--primary-color)";
          const ct = isImage ? "Image" : "Video";
          badge.innerHTML = `<i class="material-icons" style="font-size:14px;color:${color}">${icon}</i> ${data.platform} · ${ct}`;
          badge.style.cssText = `display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;background:${color}11;border:1px solid ${color}33;color:${color};margin-bottom:10px;font-size:10px;text-transform:uppercase;`;
          resTitle.parentElement.insertBefore(badge, resTitle);
        }
        if (data.platform_warning) {
          const warn = document.createElement("div");
          warn.className = "platform-warning font-body-sm";
          warn.innerHTML = `<i class="material-icons" style="font-size:16px;vertical-align:middle;margin-right:4px;">warning</i> ${data.platform_warning}`;
          resTitle.parentElement.insertBefore(warn, resTitle);
        }
      }, 280);

      if (localStorage.getItem("userLoggedIn") === "true") {
        let h = JSON.parse(localStorage.getItem("dl_history") || "[]");
        h = h.filter(i => i.url !== url);
        h.unshift({ title: data.title || "Media", thumb: data.thumbnail || "", url, date: new Date().toLocaleDateString() });
        localStorage.setItem("dl_history", JSON.stringify(h.slice(0, 15)));
        updateUI();
      }

      if (isImage) {
        setTimeout(() => { triggerDirectDownload(`${BASE_URL}/process_merge?url=${encodeURIComponent(url)}`); }, 800);
      } else {
        startSSEStream(url);
      }

    } catch (err) {
      skeletonLoader.style.display = "none";
      skeletonLoader.style.opacity = "0";
      errorMsg.innerText = "Error: " + err.message;
    } finally {
      urlInput.classList.remove("input-processing");
      downloadBtn.innerHTML = `Analyze Link <i class="material-icons right">bolt</i>`;
      downloadBtn.disabled = false;
    }
  });

  urlInput.addEventListener("keydown", (e) => { if (e.key === "Enter") downloadBtn.click(); });

  updateUI(); toggleClearBtn();
});

const ss = document.createElement("style");
ss.innerText = `@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`;
document.head.appendChild(ss);