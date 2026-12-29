(function () {
  'use strict';

  var config = window.PORTFOLIO_CONFIG || {};
  var sampleData = window.PORTFOLIO_SAMPLE_DATA || {
    categories: [],
    works: [],
    experiences: [],
    logos: [],
    expertise: [],
    marqueeWorks: [],
    about: null,
    isSampleData: true
  };
  var normalizeDriveUrl =
    (window.PORTFOLIO_UTILS && window.PORTFOLIO_UTILS.normalizeDriveUrl) ||
    function (u) { return u || ''; };
  var getToolIconSvg =
    (window.PORTFOLIO_UTILS && window.PORTFOLIO_UTILS.getToolIconSvg) ||
    function () { return ''; };

  var prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = {
    data: null,
    activeCategory: 'All',
    activeIndustry: 'All',
    worksPage: 1,
    worksPerPage: 8,
    activeWork: null,
    visibleCount: 0,
    batchSize: 12,
    lightboxIndex: 0,
    lastFocusedEl: null,
    openedViaKeyboard: false,
    toastTimer: null,
    logoResizeHandler: null,
    modalLogoResizeHandler: null,
    marqueeResizeHandler: null,
    marqueeItems: [],
    revealObserver: null,
    revealScrollBound: false
  };

  var ROLE_LIST = [
    'a Graphic Designer.',
    'a Social Media Designer.',
    'a Brand Designer.'
  ];

  var SOCIAL_ICONS = {
    instagram:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="3" width="18" height="18" rx="5"></rect>' +
      '<circle cx="12" cy="12" r="4"></circle>' +
      '<circle cx="17.5" cy="6.5" r="0.8" fill="currentColor"></circle>' +
      '</svg>',
    linkedin:
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
      '<path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>' +
      '</svg>'
  };

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message) {
    var toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      toast.hidden = true;
    }, 2600);
  }

  var activeScrollRaf = 0;

  function smoothScrollToY(targetY) {
    if (activeScrollRaf) {
      cancelAnimationFrame(activeScrollRaf);
      activeScrollRaf = 0;
    }
    var maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    var endY = Math.max(0, Math.min(maxY, Math.round(targetY)));
    if (prefersReducedMotion) {
      window.scrollTo(0, endY);
      return;
    }
    var startY = window.scrollY || window.pageYOffset || 0;
    var delta = endY - startY;
    if (Math.abs(delta) < 2) {
      window.scrollTo(0, endY);
      return;
    }
    var duration = Math.min(720, Math.max(340, Math.abs(delta) * 0.42));
    var startTime = null;

    function cancelOnInput() {
      if (activeScrollRaf) {
        cancelAnimationFrame(activeScrollRaf);
        activeScrollRaf = 0;
      }
      cleanupCancel();
    }
    function cleanupCancel() {
      window.removeEventListener('wheel', cancelOnInput);
      window.removeEventListener('touchstart', cancelOnInput);
      window.removeEventListener('keydown', cancelOnInput);
    }

    window.addEventListener('wheel', cancelOnInput, { passive: true, once: true });
    window.addEventListener('touchstart', cancelOnInput, { passive: true, once: true });
    window.addEventListener('keydown', cancelOnInput, { passive: true, once: true });

    function step(ts) {
      if (startTime === null) startTime = ts;
      var t = Math.min(1, (ts - startTime) / duration);
      var eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      window.scrollTo(0, startY + delta * eased);
      if (t < 1) {
        activeScrollRaf = requestAnimationFrame(step);
      } else {
        activeScrollRaf = 0;
        cleanupCancel();
      }
    }
    activeScrollRaf = requestAnimationFrame(step);
  }

  function smoothScrollToElement(el) {
    if (!el) return;
    var offset = 96;
    var top = el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0) - offset;
    smoothScrollToY(top);
  }

  // Equal visual area scaler: r = natW / natH, w = sqrt(A*r), h = sqrt(A/r), clamped proportionally
  function applyVisualArea(img, targetArea, maxW, maxH, mobileFactor) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    var factor = window.innerWidth < 768 ? mobileFactor : 1;
    var ratio = img.naturalWidth / img.naturalHeight;
    var manualScale = parseFloat(img.getAttribute('data-scale') || '1');
    if (isNaN(manualScale) || manualScale <= 0) manualScale = 1;

    var w = Math.sqrt(targetArea * ratio) * manualScale * factor;
    var h = Math.sqrt(targetArea / ratio) * manualScale * factor;
    var capW = maxW * factor;
    var capH = maxH * factor;
    var clamp = Math.min(1, capW / w, capH / h);

    img.style.width = (w * clamp).toFixed(1) + 'px';
    img.style.height = (h * clamp).toFixed(1) + 'px';
  }

  // ==========================================================================
  // 1. Static Config Binding
  // ==========================================================================
  function initConfigBindings() {
    var yearEl = $('current-year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    // Optional navbar logo override from config.js (empty displays "Byrosandi®" text)
    applyNavbarLogo(config.navbarLogoUrl || '');

    if (config.heroSkyUrl) {
      var skyImg = $('hero-sky-bg');
      if (skyImg) skyImg.src = normalizeDriveUrl(config.heroSkyUrl);
    }

    var waBtn = $('btn-whatsapp');
    if (waBtn) {
      var phone = String(config.whatsappNumber || '').replace(/[^0-9]/g, '');
      var template = encodeURIComponent(config.whatsappTemplate || '');
      waBtn.href = phone ? 'https://wa.me/' + phone + '?text=' + template : '#contact';
    }

    var emailText = $('email-address-text');
    if (emailText && config.email) emailText.textContent = config.email;

    var copyBtn = $('btn-copy-email');
    if (copyBtn) {
      var copyIconHtml =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>' +
        '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>' +
        '</svg>';
      var checkIconHtml =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4149E0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="20 6 9 17 4 12"></polyline>' +
        '</svg>';

      copyBtn.addEventListener('click', function () {
        var email = config.email || '';
        if (!email) return;
        copyText(email).then(function () {
          var badge = $('copy-icon-badge');
          if (badge) {
            badge.innerHTML = checkIconHtml;
            setTimeout(function () { badge.innerHTML = copyIconHtml; }, 2200);
          }
          showToast('Copied ' + email);
        });
      });
    }

    // Floating Back to Top button
    var backTopBtn = $('btn-back-top');
    if (backTopBtn) {
      backTopBtn.addEventListener('click', function () {
        smoothScrollToY(0);
      });
      var fabRaf = false;
      var toggleFab = function () {
        if (fabRaf) return;
        fabRaf = true;
        requestAnimationFrame(function () {
          backTopBtn.classList.toggle('is-visible', window.scrollY > 360);
          fabRaf = false;
        });
      };
      window.addEventListener('scroll', toggleFab, { passive: true });
      backTopBtn.classList.toggle('is-visible', window.scrollY > 360);
    }

    var heroPortraitSrc = config.portraitUrl ? normalizeDriveUrl(config.portraitUrl) : '';
    var aboutPortraitSrc = config.aboutPortraitUrl
      ? normalizeDriveUrl(config.aboutPortraitUrl)
      : heroPortraitSrc;

    if (heroPortraitSrc) {
      var heroPortrait = $('hero-portrait');
      if (heroPortrait) {
        heroPortrait.innerHTML = '';
        var hImg = document.createElement('img');
        hImg.src = heroPortraitSrc;
        hImg.alt = (config.ownerName || 'Farhadian Rosandi') + ' portrait';
        hImg.width = 1069;
        hImg.height = 1600;
        hImg.fetchPriority = 'high';
        hImg.decoding = 'async';
        hImg.draggable = false;
        heroPortrait.appendChild(hImg);
      }
    }

    if (aboutPortraitSrc) {
      var profilePhoto = $('profile-card-photo');
      if (profilePhoto) {
        profilePhoto.innerHTML = '';
        var pImg = document.createElement('img');
        pImg.src = aboutPortraitSrc;
        pImg.alt = config.ownerName || 'Farhadian Rosandi';
        pImg.width = 2552;
        pImg.height = 2552;
        pImg.decoding = 'async';
        pImg.draggable = false;
        profilePhoto.appendChild(pImg);
      }
    }

    var socials = Array.isArray(config.socials) ? config.socials : [];

    // About tilt-card small social icons
    var profileSocials = $('profile-card-socials');
    if (profileSocials) {
      profileSocials.innerHTML = '';
      socials.forEach(function (item) {
        var a = document.createElement('a');
        a.className = 'profile-social-btn';
        a.href = item.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.setAttribute('aria-label', item.label);
        a.title = item.label;
        var iconKey = String(item.key || item.label || '').toLowerCase();
        a.innerHTML = SOCIAL_ICONS[iconKey] || '';
        profileSocials.appendChild(a);
      });
    }

    // Footer vertical socials column: Instagram & LinkedIn ONLY
    var footerSocials = $('footer-socials');
    if (footerSocials) {
      footerSocials.innerHTML = '';
      var allowed = socials.filter(function (s) {
        var k = String(s.key || s.label || '').toLowerCase();
        return k === 'instagram' || k === 'linkedin';
      });
      if (!allowed.length) {
        allowed = [
          { label: 'Instagram', url: 'https://www.instagram.com/farhadianr_/' },
          { label: 'LinkedIn', url: 'https://www.linkedin.com/in/farhadianrp/' }
        ];
      }
      allowed.forEach(function (item) {
        var a = document.createElement('a');
        a.href = item.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = item.label;
        footerSocials.appendChild(a);
      });
    }
  }

  function applyNavbarLogo(rawUrl) {
    var img = $('navbar-logo-img');
    var txt = $('navbar-logo-text');
    if (!img || !txt) return;

    var url = rawUrl ? normalizeDriveUrl(String(rawUrl).trim()) : '';
    if (!url) {
      img.hidden = true;
      img.removeAttribute('src');
      txt.hidden = false;
      return;
    }

    img.onerror = function () {
      img.hidden = true;
      txt.hidden = false;
    };
    img.onload = function () {
      img.hidden = false;
      txt.hidden = true;
    };
    img.src = url;
    if (img.complete && img.naturalWidth > 0) {
      img.hidden = false;
      txt.hidden = true;
    }
  }

  function applyAboutData(about, sheetTools) {
    var src = about || {};
    var expHeading = $('exp-about-heading');
    var expBio = $('exp-side-bio');

    applyNavbarLogo(src.navbarLogoUrl || config.navbarLogoUrl || '');

    if (expHeading && (src.heading || config.aboutHeading)) {
      expHeading.textContent = src.heading || config.aboutHeading;
    }
    if (expBio && (src.bio || config.aboutBio)) {
      expBio.textContent = src.bio || config.aboutBio;
    }

    var cvUrl = String(src.cvUrl || config.cvUrl || '').trim();
    var cvBtn = $('btn-download-cv');
    if (cvBtn) {
      var cloned = cvBtn.cloneNode(true);
      cvBtn.parentNode.replaceChild(cloned, cvBtn);
      if (cvUrl && cvUrl.charAt(0) !== '#') {
        cloned.href = cvUrl;
        cloned.setAttribute('target', '_blank');
        cloned.setAttribute('rel', 'noopener noreferrer');
      } else {
        cloned.href = '#contact';
        cloned.addEventListener('click', function (e) {
          e.preventDefault();
          showToast('Add your real CV PDF link in Google Sheet About (Link CV) or config.js');
        });
      }
    }

    // Prefer dedicated Sheet "Tools" (Nama, Link Ikon, Urutan); fallback to About.tools / config
    var normalizedTools = [];
    if (Array.isArray(sheetTools) && sheetTools.length) {
      normalizedTools = sheetTools.slice().sort(function (a, b) {
        return (Number(a.order) || 999) - (Number(b.order) || 999);
      }).map(function (t) {
        return { name: t.name || '', iconUrl: t.iconUrl || '' };
      });
    } else {
      var fallbackList = Array.isArray(src.tools) && src.tools.length
        ? src.tools
        : (Array.isArray(config.workflowTools) ? config.workflowTools : []);
      normalizedTools = fallbackList.map(function (name) {
        return { name: String(name || ''), iconUrl: '' };
      });
    }

    var toolsEl = $('workflow-icons');
    if (toolsEl) {
      toolsEl.innerHTML = '';
      normalizedTools.forEach(function (tool) {
        if (!tool.name) return;
        var li = document.createElement('li');
        li.className = 'workflow-icon-item';
        li.title = tool.name;
        li.setAttribute('aria-label', tool.name);

        if (tool.iconUrl) {
          var img = document.createElement('img');
          img.src = normalizeDriveUrl(tool.iconUrl);
          img.alt = tool.name;
          img.width = 30;
          img.height = 30;
          img.loading = 'lazy';
          img.addEventListener('error', function () {
            li.innerHTML = getToolIconSvg(tool.name);
          });
          li.appendChild(img);
        } else {
          li.innerHTML = getToolIconSvg(tool.name);
        }

        toolsEl.appendChild(li);
      });
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () {
        return fallbackCopy(text);
      });
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise(function (resolve) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.setAttribute('data-allow-copy', '1');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); } catch (err) {}
      document.body.removeChild(area);
      resolve();
    });
  }

  // ==========================================================================
  // 2. Navigation (transparent aligned -> floating pill; no sticky scroll-spy)
  // ==========================================================================
  function initNavigation() {
    var header = $('site-header');
    var toggle = $('menu-toggle');
    var drawer = $('mobile-drawer');
    var mobileLinks = document.querySelectorAll('.mobile-nav-link, .mobile-nav-cta');

    var navRaf = false;
    function updateNavScroll() {
      if (!header || navRaf) return;
      navRaf = true;
      requestAnimationFrame(function () {
        header.classList.toggle('is-scrolled', window.scrollY > 36);
        navRaf = false;
      });
    }
    window.addEventListener('scroll', updateNavScroll, { passive: true });
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 36);

    function setDrawerOpen(open) {
      if (!toggle || !drawer) return;
      drawer.classList.toggle('is-open', open);
      drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    }

    if (toggle && drawer) {
      toggle.addEventListener('click', function (e) {
        setDrawerOpen(!drawer.classList.contains('is-open'));
        if (e.detail > 0) toggle.blur();
      });
      mobileLinks.forEach(function (link) {
        link.addEventListener('click', function () { setDrawerOpen(false); });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
          setDrawerOpen(false);
          toggle.focus();
        }
      });
      document.addEventListener('click', function (e) {
        if (drawer.classList.contains('is-open') && !drawer.contains(e.target) && !toggle.contains(e.target)) {
          setDrawerOpen(false);
        }
      });
    }
  }

  // ==========================================================================
  // 3. Hero Role Rotator
  // ==========================================================================
  function initRoleRotator() {
    var roleEl = $('role-text');
    if (!roleEl || prefersReducedMotion) return;
    var idx = 0;
    setInterval(function () {
      roleEl.classList.add('is-switching');
      setTimeout(function () {
        idx = (idx + 1) % ROLE_LIST.length;
        roleEl.textContent = ROLE_LIST[idx];
        roleEl.classList.remove('is-switching');
      }, 240);
    }, 2800);
  }

  // ==========================================================================
  // 4. Data Loading (Google Apps Script JSONP + Safe Fallback)
  // ==========================================================================
  function getApiUrl() {
    try {
      var params = new URLSearchParams(window.location.search);
      var queryApi = params.get('api');
      if (queryApi && queryApi.indexOf('https://script.google.com/') === 0) return queryApi;
    } catch (err) {}
    return config.GAS_WEB_APP_URL ? String(config.GAS_WEB_APP_URL).trim() : '';
  }

  function fetchJsonp(url) {
    return new Promise(function (resolve, reject) {
      var callbackName = 'portfolioCb_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
      var script = document.createElement('script');
      var timeout = setTimeout(function () {
        cleanup();
        reject(new Error('Spreadsheet request timed out.'));
      }, 9000);

      function cleanup() {
        clearTimeout(timeout);
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[callbackName]; } catch (err) { window[callbackName] = undefined; }
      }

      window[callbackName] = function (payload) {
        cleanup();
        resolve(payload);
      };
      script.onerror = function () {
        cleanup();
        reject(new Error('Could not reach Google Apps Script endpoint.'));
      };

      var sep = url.indexOf('?') === -1 ? '?' : '&';
      script.src = url + sep + 'callback=' + encodeURIComponent(callbackName) + '&t=' + Date.now();
      document.head.appendChild(script);
    });
  }

  function loadPortfolioData(forceRefresh) {
    var apiUrl = getApiUrl();
    var pill = $('data-status-pill');
    var refreshBtn = $('btn-refresh-data');

    if (refreshBtn) refreshBtn.disabled = true;

    if (!apiUrl) {
      state.data = sampleData;
      renderAll(state.data);
      if (pill) pill.hidden = true;
      if (refreshBtn) refreshBtn.hidden = true;
      return;
    }

    if (state.data && !forceRefresh) {
      renderAll(state.data);
      if (refreshBtn) refreshBtn.disabled = false;
      return;
    }

    setWorksState('Loading portfolio data from Google Sheets...');

    fetchJsonp(apiUrl)
      .then(function (payload) {
        if (!payload || !payload.ok) throw new Error((payload && payload.error) || 'Invalid response.');
        state.data = payload;
        renderAll(payload);
        if (pill) {
          pill.textContent = 'Live from Google Sheets';
          pill.classList.add('is-live');
        }
        if (forceRefresh) showToast('Portfolio synced from Google Sheets.');
      })
      .catch(function (err) {
        state.data = sampleData;
        renderAll(sampleData);
        if (pill) {
          pill.textContent = 'Sample fallback (offline)';
          pill.classList.remove('is-live');
        }
        showToast(err.message || 'Failed to sync Sheets. Showing sample data.');
      })
      .finally(function () {
        if (refreshBtn) refreshBtn.disabled = false;
      });
  }

  function setWorksState(message) {
    var box = $('works-state');
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = '';
    } else {
      box.hidden = false;
      box.textContent = message;
    }
  }

  // ==========================================================================
  // 5. Render Functions
  // ==========================================================================
  function renderAll(data) {
    applyAboutData(data.about || sampleData.about, data.tools || sampleData.tools);
    renderHeroMarquee(data.works || [], data.marqueeWorks || null);
    renderLogoTrack('about-logos-track', data.logos || []);
    renderWhatIDo(data.expertise, data.isSampleData);
    renderFilters(data.categories || [], data.industries || [], data.works || []);
    renderWorksGrid(data.works || []);
    renderTimeline(data.experiences || []);
    renderTestimonials(data.testimonials, data.isSampleData);
    initScrollReveals();
  }

  // Seamless Horizontal Continuous Marquee:
  // Duplicates items to exceed viewport width, waits for images to load/decode,
  // shifts exactly 1 full set width (including trailing gap) via --marquee-shift.
  function renderHeroMarquee(works, customMarquee) {
    var track = $('hero-marquee');
    if (!track) return;

    var baseItems = [];
    if (Array.isArray(customMarquee) && customMarquee.length) {
      baseItems = customMarquee.map(function (m) {
        var foundWork = works.find(function (w) { return w.id === m.workId; }) || works[0];
        return { work: foundWork, image: normalizeDriveUrl(m.image), alt: m.alt || 'Featured artwork' };
      });
    } else {
      works.forEach(function (w) {
        if (Array.isArray(w.designs)) {
          w.designs.slice(0, 2).forEach(function (d) {
            if (baseItems.length < 8) {
              baseItems.push({ work: w, image: normalizeDriveUrl(d.image), alt: d.caption || w.title });
            }
          });
        }
      });
    }

    state.marqueeItems = baseItems;
    if (!baseItems.length) {
      track.innerHTML = '';
      track.classList.remove('is-running');
      return;
    }

    function buildMarquee() {
      track.classList.remove('is-running');
      track.innerHTML = '';

      // Estimate card width + gap to guarantee 1 single set exceeds viewport width
      var vw = Math.max(window.innerWidth || 1440, 360);
      var approxCardW = vw < 768 ? 182 : Math.min(240, Math.max(190, vw * 0.16)) + 20;
      var oneBaseWidth = baseItems.length * approxCardW;
      var minSetWidth = Math.max(vw + approxCardW, 1440);
      var repeatsPerSet = Math.max(1, Math.ceil(minSetWidth / Math.max(oneBaseWidth, 1)));

      var singleSet = [];
      for (var r = 0; r < repeatsPerSet; r++) {
        singleSet = singleSet.concat(baseItems);
      }

      var allImgs = [];
      var groupA = null;
      for (var copy = 0; copy < 2; copy++) {
        var group = document.createElement('div');
        group.className = 'marquee-group';
        if (copy === 0) groupA = group;
        if (copy === 1) group.setAttribute('aria-hidden', 'true');

        singleSet.forEach(function (item, idx) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'marquee-item';
          btn.setAttribute('aria-label', 'Jump to Selected Works');
          if (copy === 1) btn.tabIndex = -1;

          var img = document.createElement('img');
          img.src = item.image;
          img.alt = copy === 0 && idx < baseItems.length ? item.alt : '';
          img.width = 240;
          img.height = 320;
          img.loading = 'eager';
          img.decoding = 'async';
          if (copy === 0 && idx < 4) img.setAttribute('fetchpriority', 'high');

          btn.appendChild(img);
          btn.addEventListener('click', function () {
            var worksSec = $('works');
            if (worksSec) {
              smoothScrollToElement(worksSec);
              if (typeof window.__revealSectionNow === 'function') {
                window.__revealSectionNow(worksSec);
              }
            }
          });
          group.appendChild(btn);
          allImgs.push(img);
        });

        track.appendChild(group);
      }

      function waitForImage(img) {
        return new Promise(function (resolve) {
          if (img.complete && img.naturalWidth > 0) {
            if (typeof img.decode === 'function') {
              img.decode().then(resolve).catch(resolve);
            } else {
              resolve();
            }
            return;
          }
          if (img.complete && img.naturalWidth === 0) {
            resolve();
            return;
          }
          img.addEventListener('load', function () {
            if (typeof img.decode === 'function') {
              img.decode().then(resolve).catch(resolve);
            } else {
              resolve();
            }
          }, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      }

      function applyShiftAndStart() {
        if (!groupA || !groupA.isConnected) return;
        var setWidth = groupA.getBoundingClientRect().width;
        if (setWidth > 0) {
          // Exact pixel shift for 1 complete set including its trailing padding-right gap
          var roundedShift = Math.round(setWidth * 100) / 100;
          var durationSec = Math.max(20, roundedShift / 56);
          track.style.setProperty('--marquee-shift', '-' + roundedShift + 'px');
          track.style.setProperty('--marquee-duration', durationSec.toFixed(2) + 's');
          if (!prefersReducedMotion) {
            // Restart animation cleanly from 0 with exact measured shift
            void track.offsetWidth;
            track.classList.add('is-running');
          }
        }
      }

      var started = false;
      function startOnce() {
        if (started) return;
        started = true;
        requestAnimationFrame(function () {
          requestAnimationFrame(applyShiftAndStart);
        });
      }

      var timeout = setTimeout(startOnce, 4000);
      Promise.all(allImgs.map(waitForImage)).then(function () {
        clearTimeout(timeout);
        startOnce();
      });
    }

    buildMarquee();

    if (state.marqueeResizeHandler) {
      window.removeEventListener('resize', state.marqueeResizeHandler);
    }
    var lastW = window.innerWidth;
    var mResizeTimer = null;
    state.marqueeResizeHandler = function () {
      clearTimeout(mResizeTimer);
      mResizeTimer = setTimeout(function () {
        if (Math.abs(window.innerWidth - lastW) > 12) {
          lastW = window.innerWidth;
          buildMarquee();
        }
      }, 180);
    };
    window.addEventListener('resize', state.marqueeResizeHandler, { passive: true });
  }

  // Client Logos slider: A=4800px^2, max 160x72, slot 180x80, mobile 70%, NO hover pause
  function renderLogoTrack(trackId, logos) {
    var track = $(trackId);
    if (!track) return;
    track.innerHTML = '';
    if (!logos.length) return;

    var baseList = logos.slice();
    while (baseList.length < 8) {
      baseList = baseList.concat(logos);
    }

    var logoImgs = [];
    for (var copy = 0; copy < 2; copy++) {
      var group = document.createElement('div');
      group.className = 'logos-group';
      if (copy === 1) group.setAttribute('aria-hidden', 'true');

      baseList.forEach(function (logo) {
        var wrap = document.createElement('div');
        wrap.className = 'logo-item';
        if (logo.logoUrl) {
          var img = document.createElement('img');
          img.src = normalizeDriveUrl(logo.logoUrl);
          img.alt = copy === 0 ? logo.name : '';
          img.setAttribute('data-scale', String(logo.scale || 1));
          img.addEventListener('load', function () {
            applyVisualArea(img, 4800, 160, 72, 0.7);
          });
          if (img.complete) applyVisualArea(img, 4800, 160, 72, 0.7);
          wrap.appendChild(img);
          logoImgs.push(img);
        } else {
          var span = document.createElement('span');
          span.className = 'logo-item-text';
          span.textContent = logo.name;
          wrap.appendChild(span);
        }
        group.appendChild(wrap);
      });

      track.appendChild(group);
    }

    if (state.logoResizeHandler) {
      window.removeEventListener('resize', state.logoResizeHandler);
    }
    var resizeTimer = null;
    state.logoResizeHandler = function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        logoImgs.forEach(function (img) {
          applyVisualArea(img, 4800, 160, 72, 0.7);
        });
      }, 120);
    };
    window.addEventListener('resize', state.logoResizeHandler, { passive: true });
  }

  // What I Do (Moved from Services: light background, right-side description overlay on hover/tap)
  function renderWhatIDo(expertiseList, isSheetSample) {
    var list = $('services-list');
    var samplePill = $('expertise-sample-pill');
    var preview = $('service-preview');
    var previewImg = $('preview-img');
    var previewInfo = preview ? preview.querySelector('.preview-info-stack') : null;
    var previewName = $('preview-name');
    var previewDesc = $('preview-desc');
    if (!list) return;

    var hasLive = Array.isArray(expertiseList) && expertiseList.length > 0;
    var items = hasLive ? expertiseList.slice() : (sampleData.expertise || []).slice();
    items.sort(function (a, b) {
      return (Number(a.order) || 999) - (Number(b.order) || 999);
    });

    if (samplePill) {
      samplePill.hidden = !(isSheetSample || !hasLive);
    }

    list.innerHTML = '';
    if (!items.length) return;

    var swapTimer = null;
    var rowMeta = new WeakMap();

    items.forEach(function (item, idx) {
      var fallbackSample = (sampleData.expertise || [])[idx] || {};
      var imgUrl = item.image || fallbackSample.image || '';
      var numLabel = '[' + (idx + 1 < 10 ? '0' + (idx + 1) : String(idx + 1)) + ']';
      var panelId = 'service-panel-' + idx;

      var wrap = document.createElement('div');
      wrap.className = 'service-item';
      wrap.setAttribute('role', 'listitem');

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'service-row';
      btn.setAttribute('data-reveal', '');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', panelId);

      rowMeta.set(btn, {
        img: imgUrl,
        name: item.title || '',
        desc: item.description || ''
      });

      var nameSpan = document.createElement('span');
      nameSpan.className = 'service-name';
      nameSpan.textContent = (item.title || '') + ' ';
      var sup = document.createElement('sup');
      sup.textContent = numLabel;
      nameSpan.appendChild(sup);
      btn.appendChild(nameSpan);

      var chevron = document.createElement('span');
      chevron.className = 'service-chevron';
      chevron.setAttribute('aria-hidden', 'true');
      chevron.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="6 9 12 15 18 9"></polyline>' +
        '</svg>';
      btn.appendChild(chevron);

      var panel = document.createElement('div');
      panel.className = 'service-mobile-panel';
      panel.id = panelId;
      panel.setAttribute('aria-hidden', 'true');

      var inner = document.createElement('div');
      inner.className = 'service-mobile-inner';

      var card = document.createElement('div');
      card.className = 'service-mobile-card';

      if (imgUrl) {
        var thumbWrap = document.createElement('div');
        thumbWrap.className = 'service-mobile-thumb';
        var mImg = document.createElement('img');
        mImg.src = normalizeDriveUrl(imgUrl);
        mImg.alt = item.title || '';
        mImg.loading = 'lazy';
        mImg.draggable = false;
        thumbWrap.appendChild(mImg);
        card.appendChild(thumbWrap);
      }

      if (item.description) {
        var descP = document.createElement('p');
        descP.className = 'service-mobile-desc';
        descP.textContent = item.description;
        card.appendChild(descP);
      }

      inner.appendChild(card);
      panel.appendChild(inner);

      wrap.appendChild(btn);
      wrap.appendChild(panel);
      list.appendChild(wrap);
    });

    var rows = list.querySelectorAll('.service-row');
    var isCompactLayout = function () {
      return window.innerWidth <= 1024;
    };

    function updatePreview(row, showOverlay, instant) {
      var meta = rowMeta.get(row) || {};
      var imgPath = normalizeDriveUrl(meta.img || '');
      var nameText = meta.name || '';
      var descText = meta.desc || '';

      if (preview) {
        preview.classList.toggle('is-desc-visible', Boolean(showOverlay && descText));
      }

      if (instant || prefersReducedMotion) {
        if (imgPath && previewImg) previewImg.src = imgPath;
        if (previewImg) previewImg.alt = nameText;
        if (previewName) previewName.textContent = nameText;
        if (previewDesc) previewDesc.textContent = descText;
        return;
      }

      clearTimeout(swapTimer);
      if (previewImg) previewImg.classList.add('is-swapping');
      if (previewInfo) previewInfo.classList.add('is-swapping');

      swapTimer = setTimeout(function () {
        if (imgPath && previewImg) previewImg.src = imgPath;
        if (previewImg) previewImg.alt = nameText;
        if (previewName) previewName.textContent = nameText;
        if (previewDesc) previewDesc.textContent = descText;
        if (previewImg) previewImg.classList.remove('is-swapping');
        if (previewInfo) previewInfo.classList.remove('is-swapping');
      }, 140);
    }

    function clearActiveRows() {
      rows.forEach(function (r) {
        r.classList.remove('is-active');
        r.setAttribute('aria-expanded', 'false');
        var parentItem = r.closest('.service-item');
        if (parentItem) {
          parentItem.classList.remove('is-open');
          var p = parentItem.querySelector('.service-mobile-panel');
          if (p) p.setAttribute('aria-hidden', 'true');
        }
      });
    }

    rows.forEach(function (row) {
      row.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch' || isCompactLayout()) return;
        clearActiveRows();
        row.classList.add('is-active');
        row.setAttribute('aria-expanded', 'true');
        updatePreview(row, true, false);
      });
      row.addEventListener('focus', function () {
        if (isCompactLayout()) return;
        clearActiveRows();
        row.classList.add('is-active');
        row.setAttribute('aria-expanded', 'true');
        updatePreview(row, true, false);
      });
      row.addEventListener('blur', function () {
        if (!isCompactLayout()) {
          row.classList.remove('is-active');
          row.setAttribute('aria-expanded', 'false');
          if (preview && !list.querySelector('.service-row.is-active')) {
            preview.classList.remove('is-desc-visible');
          }
        }
      });
      row.addEventListener('click', function () {
        var wasActive = row.classList.contains('is-active');
        clearActiveRows();
        if (isCompactLayout() && wasActive) {
          if (preview) preview.classList.remove('is-desc-visible');
          return;
        }
        row.classList.add('is-active');
        row.setAttribute('aria-expanded', 'true');
        if (isCompactLayout()) {
          var parentItem = row.closest('.service-item');
          if (parentItem) {
            parentItem.classList.add('is-open');
            var p = parentItem.querySelector('.service-mobile-panel');
            if (p) p.setAttribute('aria-hidden', 'false');
          }
        }
        updatePreview(row, true, false);
      });
    });

    list.onpointerleave = function (e) {
      if (e.pointerType === 'touch' || isCompactLayout()) return;
      clearActiveRows();
      if (preview) preview.classList.remove('is-desc-visible');
    };

    // Initial preview shows image & title without locking a hovered/overlay state
    if (rows[0]) {
      updatePreview(rows[0], false, true);
    }
  }

  // Real Experiences, Real Stories (Sheet "Testimoni"; hidden when empty)
  function renderTestimonials(list, isSheetSample) {
    var section = $('testimonials');
    var grid = $('testimonials-grid');
    var samplePill = $('testimonials-sample-pill');
    if (!section || !grid) return;

    var items = Array.isArray(list) ? list.filter(function (t) {
      return t && t.quote && t.name;
    }) : [];

    if (!items.length) {
      grid.innerHTML = '';
      section.hidden = true;
      return;
    }

    items.sort(function (a, b) {
      return (Number(a.order) || 999) - (Number(b.order) || 999);
    });

    section.hidden = false;
    if (samplePill) {
      samplePill.hidden = !isSheetSample;
    }

    grid.innerHTML = '';
    items.forEach(function (t) {
      var card = document.createElement('article');
      card.className = 'testimonial-card';
      card.setAttribute('data-reveal', '');

      var top = document.createElement('div');
      var starsWrap = document.createElement('div');
      starsWrap.className = 'testimonial-stars';
      starsWrap.setAttribute('aria-label', '5 out of 5 stars');
      var starSvg =
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">' +
        '<path d="M12 2.2l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.09l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.2z"/>' +
        '</svg>';
      starsWrap.innerHTML = starSvg + starSvg + starSvg + starSvg + starSvg;

      var quote = document.createElement('blockquote');
      quote.className = 'testimonial-quote';
      quote.textContent = '\u201C' + String(t.quote || '').replace(/^["\u201C]+|["\u201D]+$/g, '') + '\u201D';
      top.appendChild(starsWrap);
      top.appendChild(quote);

      var author = document.createElement('footer');
      author.className = 'testimonial-author';
      var name = document.createElement('p');
      name.className = 'testimonial-name';
      name.textContent = t.name;
      var meta = document.createElement('p');
      meta.className = 'testimonial-meta';
      var parts = [];
      if (t.role) parts.push(t.role);
      if (t.brand) parts.push(t.brand);
      meta.textContent = parts.join(' • ');
      author.appendChild(name);
      if (parts.length) author.appendChild(meta);

      card.appendChild(top);
      card.appendChild(author);
      grid.appendChild(card);
    });
  }

  function renderFilters(categories, industries, works) {
    var catSelect = $('filter-category-select');
    var indSelect = $('filter-industry-select');

    if (catSelect) {
      var catNames = ['All'];
      (categories || []).forEach(function (c) {
        if (c.name && catNames.indexOf(c.name) === -1) catNames.push(c.name);
      });
      (works || []).forEach(function (w) {
        if (w.category && catNames.indexOf(w.category) === -1) catNames.push(w.category);
      });
      catSelect.innerHTML = '';
      catNames.forEach(function (name) {
        var opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name === 'All' ? 'All Categories' : name;
        catSelect.appendChild(opt);
      });
      catSelect.value = catNames.indexOf(state.activeCategory) !== -1 ? state.activeCategory : 'All';
      catSelect.onchange = function () {
        state.activeCategory = catSelect.value;
        state.worksPage = 1;
        renderWorksGrid(works);
      };
    }

    if (indSelect) {
      var indNames = ['All'];
      var sortedInd = (industries || []).slice().sort(function (a, b) {
        return (Number(a.order) || 999) - (Number(b.order) || 999);
      });
      sortedInd.forEach(function (ind) {
        if (ind.name && indNames.indexOf(ind.name) === -1) indNames.push(ind.name);
      });
      (works || []).forEach(function (w) {
        if (w.industry && indNames.indexOf(w.industry) === -1) indNames.push(w.industry);
      });
      indSelect.innerHTML = '';
      indNames.forEach(function (name) {
        var opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name === 'All' ? 'All Industries' : name;
        indSelect.appendChild(opt);
      });
      indSelect.value = indNames.indexOf(state.activeIndustry) !== -1 ? state.activeIndustry : 'All';
      indSelect.onchange = function () {
        state.activeIndustry = indSelect.value;
        state.worksPage = 1;
        renderWorksGrid(works);
      };
    }
  }

  // Selected Works: Category + Industry filters, sorted by order, max 8 cards/page with pagination
  function renderWorksGrid(works) {
    var grid = $('works-grid');
    var pagEl = $('works-pagination');
    if (!grid) return;
    grid.innerHTML = '';

    var sorted = (works || []).slice().sort(function (a, b) {
      return (Number(a.order) || 999) - (Number(b.order) || 999);
    });

    var filtered = sorted.filter(function (w) {
      var catOk = state.activeCategory === 'All' || w.category === state.activeCategory;
      var indOk = state.activeIndustry === 'All' || w.industry === state.activeIndustry;
      return catOk && indOk;
    });

    if (!filtered.length) {
      setWorksState('No projects match this Category and Industry filter yet.');
      if (pagEl) {
        pagEl.innerHTML = '';
        pagEl.hidden = true;
      }
      return;
    }

    setWorksState('');

    var perPage = state.worksPerPage || 8;
    var totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (state.worksPage > totalPages) state.worksPage = totalPages;
    if (state.worksPage < 1) state.worksPage = 1;

    var startIdx = (state.worksPage - 1) * perPage;
    var pageItems = filtered.slice(startIdx, startIdx + perPage);

    pageItems.forEach(function (work) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'work-card';
      card.setAttribute('data-reveal', '');
      card.setAttribute('aria-label', 'Open project ' + work.title);

      var thumbBox = document.createElement('div');
      thumbBox.className = 'work-thumb-box';

      if (work.thumbnail) {
        var single = document.createElement('img');
        single.className = 'work-thumb-single';
        single.src = normalizeDriveUrl(work.thumbnail);
        single.alt = work.title + ' thumbnail';
        single.loading = 'lazy';
        thumbBox.appendChild(single);
      } else {
        var previews = Array.isArray(work.previewImages) && work.previewImages.length
          ? work.previewImages.slice(0, 3)
          : (Array.isArray(work.designs) ? work.designs.slice(0, 3).map(function (d) { return d.image; }) : []);

        if (previews.length) {
          var collage = document.createElement('div');
          collage.className = 'work-collage';
          collage.setAttribute('aria-hidden', 'true');

          var bg = document.createElement('img');
          bg.className = 'work-collage-bg';
          bg.src = normalizeDriveUrl(previews[0]);
          bg.alt = '';
          bg.loading = 'lazy';
          collage.appendChild(bg);

          var fan = document.createElement('div');
          fan.className = 'work-collage-fan';

          previews.forEach(function (imgPath, idx) {
            var shot = document.createElement('div');
            var cls = 'work-collage-shot';
            if (previews.length === 3) {
              if (idx === 0) cls += ' is-side is-left';
              else if (idx === 2) cls += ' is-side is-right';
            }
            shot.className = cls;

            var sImg = document.createElement('img');
            sImg.src = normalizeDriveUrl(imgPath);
            sImg.alt = '';
            sImg.loading = 'lazy';
            shot.appendChild(sImg);
            fan.appendChild(shot);
          });

          collage.appendChild(fan);
          thumbBox.appendChild(collage);
        }
      }

      var viewBadge = document.createElement('span');
      viewBadge.className = 'work-view-badge';
      viewBadge.setAttribute('aria-hidden', 'true');
      viewBadge.textContent = 'View';
      thumbBox.appendChild(viewBadge);

      var metaRow = document.createElement('div');
      metaRow.className = 'work-meta-outside';
      var title = document.createElement('h3');
      title.className = 'work-title';
      title.textContent = work.title;
      var meta = document.createElement('p');
      meta.className = 'work-meta';
      var metaParts = [work.category || 'Project'];
      if (work.industry) metaParts.push(work.industry);
      if (work.year) metaParts.push(work.year);
      meta.textContent = metaParts.join(' / ');

      metaRow.appendChild(title);
      metaRow.appendChild(meta);

      card.appendChild(thumbBox);
      card.appendChild(metaRow);

      card.addEventListener('click', function (e) {
        openProjectModal(work, card, e.detail === 0);
      });

      grid.appendChild(card);
    });

    // Render pagination if total filtered works > 8
    if (pagEl) {
      pagEl.innerHTML = '';
      if (totalPages <= 1) {
        pagEl.hidden = true;
      } else {
        pagEl.hidden = false;

        var prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'page-btn prev';
        prevBtn.disabled = state.worksPage <= 1;
        prevBtn.setAttribute('aria-label', 'Previous page');
        prevBtn.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="15 18 9 12 15 6"></polyline></svg>';
        prevBtn.addEventListener('click', function () {
          state.worksPage -= 1;
          renderWorksGrid(works);
          var target = $('works');
          if (target) smoothScrollToElement(target);
        });
        pagEl.appendChild(prevBtn);

        for (var p = 1; p <= totalPages; p++) {
          (function (pageNum) {
            var numBtn = document.createElement('button');
            numBtn.type = 'button';
            numBtn.className = 'page-btn' + (state.worksPage === pageNum ? ' is-active' : '');
            numBtn.textContent = String(pageNum);
            if (state.worksPage === pageNum) numBtn.setAttribute('aria-current', 'page');
            numBtn.addEventListener('click', function () {
              if (state.worksPage === pageNum) return;
              state.worksPage = pageNum;
              renderWorksGrid(works);
              var target = $('works');
              if (target) smoothScrollToElement(target);
            });
            pagEl.appendChild(numBtn);
          })(p);
        }

        var nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'page-btn next';
        nextBtn.disabled = state.worksPage >= totalPages;
        nextBtn.setAttribute('aria-label', 'Next page');
        nextBtn.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="9 18 15 12 9 6"></polyline></svg>';
        nextBtn.addEventListener('click', function () {
          state.worksPage += 1;
          renderWorksGrid(works);
          var target = $('works');
          if (target) smoothScrollToElement(target);
        });
        pagEl.appendChild(nextBtn);
      }
    }

    if (typeof window.__syncSectionReveals === 'function') {
      window.__syncSectionReveals();
    }
  }

  // ==========================================================================
  // 6. Project Pop-up Modal (3 columns: Logo A=14000 | Desc | Role & Tools)
  // ==========================================================================
  function openProjectModal(work, triggerEl, fromKeyboard) {
    var modal = $('project-modal');
    if (!modal) return;

    var cols = Math.min(Math.max(Number(work.gridColumns) || 3, 1), 6);
    var rows = Math.min(Math.max(Number(work.gridRows) || 3, 1), 10);

    state.activeWork = work;
    state.batchSize = cols * rows;
    state.visibleCount = state.batchSize;
    state.lastFocusedEl = triggerEl || document.activeElement;
    state.openedViaKeyboard = Boolean(fromKeyboard);

    var logoWrap = $('modal-brand-logo');
    var logoImg = $('modal-brand-logo-img');
    if (state.modalLogoResizeHandler) {
      window.removeEventListener('resize', state.modalLogoResizeHandler);
      state.modalLogoResizeHandler = null;
    }

    if (logoWrap && logoImg) {
      if (work.brandLogo) {
        var scaleModalLogo = function () {
          applyVisualArea(logoImg, 14000, 180, 140, 0.7);
        };
        logoImg.onload = scaleModalLogo;
        logoImg.src = normalizeDriveUrl(work.brandLogo);
        logoImg.alt = work.title + ' logo';
        logoImg.style.width = '';
        logoImg.style.height = '';
        if (logoImg.complete) scaleModalLogo();
        state.modalLogoResizeHandler = scaleModalLogo;
        window.addEventListener('resize', state.modalLogoResizeHandler, { passive: true });
        logoWrap.hidden = false;
      } else {
        logoWrap.hidden = true;
      }
    }

    var kickerParts = [work.category || 'Project'];
    if (work.industry) kickerParts.push(work.industry);
    if (work.year) kickerParts.push(work.year);
    $('modal-kicker').textContent = kickerParts.join(' / ');
    $('modal-title').textContent = work.title;
    $('modal-desc').textContent = work.description || 'No description provided.';
    $('modal-role').textContent = work.role || 'Visual Designer';

    var toolsContainer = $('modal-tools');
    toolsContainer.innerHTML = '';
    var tools = Array.isArray(work.tools) ? work.tools : [];
    tools.forEach(function (tool) {
      var badge = document.createElement('span');
      badge.className = 'modal-tool-icon';
      badge.title = tool;
      badge.setAttribute('aria-label', tool);
      badge.innerHTML = '<img src="assets/icon-tools/' + (tool === 'CorelDRAW' ? 'CorelDraw' : tool) + '.png" alt="" style="width:100%;height:100%;object-fit:contain">';
      toolsContainer.appendChild(badge);
    });

    renderModalDesigns(true);

    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    var closeBtn = $('modal-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeProjectModal() {
    var modal = $('project-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (state.modalLogoResizeHandler) {
      window.removeEventListener('resize', state.modalLogoResizeHandler);
      state.modalLogoResizeHandler = null;
    }
    if (state.openedViaKeyboard && state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
    } else if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    state.openedViaKeyboard = false;
  }

  function renderModalDesigns(reset) {
    var work = state.activeWork;
    if (!work) return;

    var grid = $('modal-design-grid');
    var loadMoreWrap = $('modal-load-more-wrap');

    var designs = Array.isArray(work.designs) ? work.designs : [];
    var cols = Math.min(Math.max(Number(work.gridColumns) || 3, 1), 6);
    grid.style.setProperty('--grid-cols', String(cols));

    if (reset) {
      grid.innerHTML = '';
    }

    var currentRendered = grid.children.length;
    var targetCount = Math.min(state.visibleCount, designs.length);

    for (var i = currentRendered; i < targetCount; i++) {
      (function (globalIdx) {
        var design = designs[globalIdx];
        var tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'design-tile';
        tile.setAttribute('aria-label', 'Zoom design ' + (globalIdx + 1) + ' of ' + designs.length);

        var img = document.createElement('img');
        img.src = normalizeDriveUrl(design.image);
        img.alt = design.caption || work.title + ' design ' + (globalIdx + 1);
        img.loading = 'lazy';
        img.draggable = false;
        tile.appendChild(img);

        tile.addEventListener('click', function () {
          openLightbox(globalIdx);
        });

        grid.appendChild(tile);
      })(i);
    }

    if (loadMoreWrap) {
      loadMoreWrap.hidden = targetCount >= designs.length;
    }
  }

  // ==========================================================================
  // 7. Lightbox Zoom
  // ==========================================================================
  function openLightbox(index) {
    var work = state.activeWork;
    if (!work || !Array.isArray(work.designs) || !work.designs.length) return;
    var lb = $('lightbox-modal');
    if (!lb) return;
    state.lightboxIndex = index;
    updateLightboxContent();
    lb.hidden = false;
    var closeBtn = $('lightbox-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeLightbox() {
    var lb = $('lightbox-modal');
    if (!lb || lb.hidden) return;
    lb.hidden = true;
  }

  function stepLightbox(delta) {
    var work = state.activeWork;
    if (!work || !Array.isArray(work.designs) || !work.designs.length) return;
    var total = work.designs.length;
    state.lightboxIndex = (state.lightboxIndex + delta + total) % total;
    updateLightboxContent();
  }

  function updateLightboxContent() {
    var work = state.activeWork;
    if (!work || !work.designs) return;
    var item = work.designs[state.lightboxIndex];
    if (!item) return;

    var img = $('lightbox-image');
    img.src = normalizeDriveUrl(item.image);
    img.alt = item.caption || work.title;
    img.draggable = false;
    $('lightbox-caption').textContent = item.caption || work.title;
    $('lightbox-counter').textContent = state.lightboxIndex + 1 + ' / ' + work.designs.length;

    var single = work.designs.length <= 1;
    $('lightbox-prev').disabled = single;
    $('lightbox-next').disabled = single;
  }

  function initModals() {
    var modal = $('project-modal');
    var modalClose = $('modal-close');
    var loadMoreBtn = $('btn-load-more');

    if (modalClose) modalClose.addEventListener('click', closeProjectModal);
    if (modal) {
      modal.addEventListener('click', function (e) { if (e.target === modal) closeProjectModal(); });
      modal.addEventListener('contextmenu', function (e) {
        if (e.target.closest && e.target.closest('.modal-design-grid, .design-tile')) {
          e.preventDefault();
        }
      });
      modal.addEventListener('dragstart', function (e) {
        if (e.target.closest && e.target.closest('.modal-design-grid, .design-tile')) {
          e.preventDefault();
        }
      });
    }
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', function () {
        state.visibleCount += state.batchSize;
        renderModalDesigns(false);
      });
    }

    var lb = $('lightbox-modal');
    var lbClose = $('lightbox-close');
    var lbPrev = $('lightbox-prev');
    var lbNext = $('lightbox-next');
    var stage = $('lightbox-stage');

    if (lbClose) lbClose.addEventListener('click', closeLightbox);
    if (lbPrev) lbPrev.addEventListener('click', function () { stepLightbox(-1); });
    if (lbNext) lbNext.addEventListener('click', function () { stepLightbox(1); });
    if (lb) {
      lb.addEventListener('click', function (e) { if (e.target === lb || e.target === stage) closeLightbox(); });
      lb.addEventListener('contextmenu', function (e) {
        if (e.target.closest && e.target.closest('.lightbox-figure')) {
          e.preventDefault();
        }
      });
      lb.addEventListener('dragstart', function (e) {
        if (e.target.closest && e.target.closest('.lightbox-figure')) {
          e.preventDefault();
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if (lb && !lb.hidden) {
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowRight') stepLightbox(1);
        else if (e.key === 'ArrowLeft') stepLightbox(-1);
        return;
      }
      if (modal && !modal.hidden && e.key === 'Escape') closeProjectModal();
    });

    if (stage) {
      var startX = 0;
      stage.addEventListener('touchstart', function (e) {
        startX = e.changedTouches[0].clientX;
      }, { passive: true });
      stage.addEventListener('touchend', function (e) {
        var diff = e.changedTouches[0].clientX - startX;
        if (Math.abs(diff) > 48) stepLightbox(diff < 0 ? 1 : -1);
      }, { passive: true });
    }
  }

  // ==========================================================================
  // 8. Experience Timeline (Left milestones + center scroll-progress line)
  // ==========================================================================
  function renderTimeline(experiences) {
    var container = $('timeline-items');
    if (!container) return;
    container.innerHTML = '';

    experiences.forEach(function (exp) {
      var item = document.createElement('article');
      item.className = 'timeline-item';

      var dot = document.createElement('span');
      dot.className = 'timeline-dot';
      dot.setAttribute('aria-hidden', 'true');

      var card = document.createElement('div');
      card.className = 'timeline-card';

      var head = document.createElement('div');
      head.className = 'timeline-head';
      var role = document.createElement('h3');
      role.className = 'timeline-role';
      role.textContent = exp.role || '';
      var company = document.createElement('p');
      company.className = 'timeline-company';
      company.textContent = exp.company || '';
      head.appendChild(role);
      head.appendChild(company);

      var desc = document.createElement('p');
      desc.className = 'timeline-desc';
      desc.textContent = exp.description || '';

      var pill = document.createElement('span');
      pill.className = 'timeline-period-pill';
      pill.textContent = exp.period || '';

      card.appendChild(head);
      card.appendChild(desc);
      card.appendChild(pill);
      item.appendChild(dot);
      item.appendChild(card);
      container.appendChild(item);
    });

    initTimelineScroll();
  }

  function initTimelineScroll() {
    var col = $('exp-timeline-col');
    var progress = $('timeline-progress');
    var items = document.querySelectorAll('.timeline-item');

    if (prefersReducedMotion) {
      if (progress) progress.style.transform = 'scaleY(1)';
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }

    var timelineRaf = false;
    function updateProgress() {
      if (!col || !progress) return;
      var rect = col.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var triggerY = vh * 0.68;
      var passed = triggerY - rect.top;
      var ratio = Math.max(0, Math.min(1, passed / Math.max(rect.height, 1)));
      progress.style.transform = 'scaleY(' + ratio.toFixed(4) + ')';

      items.forEach(function (item) {
        var iRect = item.getBoundingClientRect();
        item.classList.toggle('is-visible', iRect.top < vh * 0.78);
      });
    }

    function scheduleProgress() {
      if (timelineRaf) return;
      timelineRaf = true;
      requestAnimationFrame(function () {
        updateProgress();
        timelineRaf = false;
      });
    }

    window.addEventListener('scroll', scheduleProgress, { passive: true });
    window.addEventListener('resize', scheduleProgress, { passive: true });
    updateProgress();
  }

  // Cross-browser smooth anchor scroll (macOS Safari/Chrome inertial-safe)
  function initSmoothScroll() {
    document.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!link) return;
      var href = link.getAttribute('href') || '';
      if (href.length < 2) return;
      var target = document.getElementById(href.slice(1));
      if (!target) return;

      e.preventDefault();
      if (href === '#hero') {
        smoothScrollToY(0);
      } else {
        smoothScrollToElement(target);
      }

      try {
        history.replaceState(null, '', href);
      } catch (err) {}

      // Ensure target section reveals immediately when jumped via navbar
      if (typeof window.__revealSectionNow === 'function') {
        window.__revealSectionNow(target);
      }
    });
  }

  // Repeating scroll entrance animation per section (24px rise, 600ms ease-out, 80ms stagger)
  function initScrollReveals() {
    return; // diganti animasi per elemen di akhir file
    var sections = document.querySelectorAll('[data-reveal-section]');
    if (!sections.length) return;

    function assignStaggers(sec) {
      var items = sec.querySelectorAll('[data-reveal]');
      items.forEach(function (el, idx) {
        var step = Math.min(idx, 10);
        el.style.setProperty('--reveal-delay', (step * 80) + 'ms');
      });
    }

    function setSectionInView(sec, inView) {
      var items = sec.querySelectorAll('[data-reveal]');
      items.forEach(function (el) {
        el.classList.toggle('is-inview', inView);
      });
    }

    sections.forEach(assignStaggers);

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      document.documentElement.classList.remove('anim-ready');
      sections.forEach(function (sec) { setSectionInView(sec, true); });
      return;
    }

    document.documentElement.classList.add('anim-ready');

    if (state.revealObserver) {
      state.revealObserver.disconnect();
    }

    function checkVisibleSections() {
      var vh = window.innerHeight || document.documentElement.clientHeight;
      sections.forEach(function (sec) {
        if (sec.hidden) return;
        var rect = sec.getBoundingClientRect();
        var visible = rect.top < vh * 0.96 && rect.bottom > vh * 0.04;
        setSectionInView(sec, visible);
      });
    }

    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var sec = entry.target;
          if (sec.hidden) return;
          if (entry.isIntersecting) {
            setSectionInView(sec, true);
          } else {
            setSectionInView(sec, false);
          }
        });
      },
      { threshold: 0.04, rootMargin: '0px 0px -20px 0px' }
    );

    state.revealObserver = io;
    sections.forEach(function (sec) { io.observe(sec); });

    window.__revealSectionNow = function (el) {
      var sec = el && el.closest ? el.closest('[data-reveal-section]') : el;
      if (sec) {
        assignStaggers(sec);
        setSectionInView(sec, true);
      }
    };
    window.__syncSectionReveals = function () {
      sections.forEach(assignStaggers);
      checkVisibleSections();
    };

    if (!state.revealScrollBound) {
      state.revealScrollBound = true;
      var scrollTick = false;
      window.addEventListener('scroll', function () {
        if (scrollTick) return;
        scrollTick = true;
        requestAnimationFrame(function () {
          checkVisibleSections();
          scrollTick = false;
        });
      }, { passive: true });
      window.addEventListener('resize', checkVisibleSections, { passive: true });
    }

    // Immediate first pass so above-the-fold or jumped sections are never stuck hidden
    requestAnimationFrame(checkVisibleSections);
  }

  function init() {
    initConfigBindings();
    initNavigation();
    initSmoothScroll();
    initRoleRotator();
    initModals();

    var refreshBtn = $('btn-refresh-data');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () {
        loadPortfolioData(true);
      });
    }

    loadPortfolioData(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

/* Footer wordmark: isi penuh lebar layar di HP/tablet */
(function () {
  var el = document.querySelector('.footer-wordmark');
  if (!el) return;
  function fit() {
    el.style.fontSize = '';
    if (window.innerWidth > 860) return;
    el.style.fontSize = '100px';
    el.style.fontSize = (100 * (el.parentNode.clientWidth - 24) / el.offsetWidth) + 'px';
  }
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('load', fit);
  if (document.fonts) document.fonts.ready.then(fit);
})();

/* Entrance animation per elemen saat di-scroll; tutup menu saat latar diketuk */
(function () {
  var drawer = document.getElementById('mobile-drawer');
  if (drawer) drawer.addEventListener('click', function (e) {
    if (e.target === drawer) document.getElementById('menu-toggle').click();
  });
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var SEL = '[data-reveal], .hero-left > *, .hero-visual, .hero-marquee-wrap, main section h2, main section h2 ~ p, .work-card, .service-row, .preview-img-wrap, .preview-info-stack, .timeline-card, .profile-card, .about-copy-col > *, .about-logos-row, footer h2, footer p, footer a, .footer-logo';
  var seen = new WeakSet();
  var io = new IntersectionObserver(function (entries) {
    var n = 0;
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var el = en.target, delay = Math.min(n++, 6) * 90;
      io.unobserve(el);
      el.style.transitionDelay = delay + 'ms';
      el.classList.add('rv-in');
      setTimeout(function () { el.classList.remove('rv', 'rv-in'); el.style.transitionDelay = ''; }, delay + 1150);
    });
  }, { rootMargin: '0px 0px -24px 0px' });
  function scan() {
    document.querySelectorAll(SEL).forEach(function (el) {
      if (seen.has(el)) return;
      seen.add(el);
      if (el.parentElement.closest('.rv')) return;
      el.classList.add('rv');
      io.observe(el);
    });
  }
  var scanRaf = false;
  function scheduleScan() {
    if (scanRaf) return;
    scanRaf = true;
    requestAnimationFrame(function () {
      scan();
      scanRaf = false;
    });
  }
  scan();
  new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
})();

/* Asset Protection: deter right-click, drag, copy, save/print/DevTools shortcuts, and revoke blob URLs over HTTP(S) */
(function () {
  var isEditable = function (el) {
    if (!el) return false;
    if (el.hasAttribute && el.hasAttribute('data-allow-copy')) return true;
    var tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  };

  document.addEventListener('contextmenu', function (e) {
    if (!isEditable(e.target)) e.preventDefault();
  }, { capture: true });

  document.addEventListener('dragstart', function (e) {
    e.preventDefault();
  }, { capture: true });

  document.addEventListener('selectstart', function (e) {
    if (!isEditable(e.target)) e.preventDefault();
  }, { capture: true });

  ['copy', 'cut'].forEach(function (evt) {
    document.addEventListener(evt, function (e) {
      if (!isEditable(e.target)) e.preventDefault();
    }, { capture: true });
  });

  document.addEventListener('keydown', function (e) {
    var k = String(e.key || '').toLowerCase();
    var mod = e.ctrlKey || e.metaKey;
    /* Keep DevTools / Inspect Element shortcuts (F12, Ctrl/Cmd+Shift+I/J/C/M) open for mobile preview */
    if (
      (mod && !e.shiftKey && (k === 'u' || k === 's' || k === 'p')) ||
      (mod && !e.shiftKey && !isEditable(e.target) && (k === 'c' || k === 'x' || k === 'a'))
    ) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { capture: true });

  var canBlobProtect =
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    typeof window.fetch === 'function' &&
    window.URL &&
    typeof window.URL.createObjectURL === 'function';

  var blobCache = new Map();
  var reqSeq = 0;

  function applyBlobSrc(img, blob, reqId) {
    if (img.__agReqId !== reqId) return;
    var objectUrl = URL.createObjectURL(blob);
    img.__agBlobUrl = objectUrl;
    var revoke = function () {
      if (img.__agBlobUrl === objectUrl) {
        setTimeout(function () {
          try { URL.revokeObjectURL(objectUrl); } catch (err) {}
        }, 60);
      }
      img.removeEventListener('load', revoke);
      img.removeEventListener('error', revoke);
    };
    img.addEventListener('load', revoke);
    img.addEventListener('error', revoke);
    img.src = objectUrl;
  }

  function hardenImg(img) {
    if (!img || img.tagName !== 'IMG') return;
    img.draggable = false;
    img.setAttribute('draggable', 'false');

    if (!canBlobProtect) return;
    var rawAttr = img.getAttribute('src') || '';
    if (!rawAttr || rawAttr.indexOf('blob:') === 0 || rawAttr.indexOf('data:') === 0) return;

    var resolved = '';
    try {
      var parsed = new URL(rawAttr, window.location.href);
      if (parsed.origin !== window.location.origin) return;
      resolved = parsed.href;
    } catch (err) {
      return;
    }

    if (img.__agPendingOrig === resolved) return;
    img.__agPendingOrig = resolved;
    var reqId = ++reqSeq;
    img.__agReqId = reqId;

    var cached = blobCache.get(resolved);
    if (cached) {
      img.__agPendingOrig = '';
      applyBlobSrc(img, cached, reqId);
      return;
    }

    fetch(resolved, { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.blob() : null; })
      .then(function (blob) {
        if (img.__agPendingOrig === resolved) img.__agPendingOrig = '';
        if (!blob) return;
        blobCache.set(resolved, blob);
        applyBlobSrc(img, blob, reqId);
      })
      .catch(function () {
        if (img.__agPendingOrig === resolved) img.__agPendingOrig = '';
      });
  }

  function scanImgs(root) {
    if (!root) return;
    if (root.tagName === 'IMG') {
      hardenImg(root);
      return;
    }
    if (root.querySelectorAll) {
      root.querySelectorAll('img').forEach(hardenImg);
    }
  }

  scanImgs(document);
  new MutationObserver(function (mutations) {
    mutations.forEach(function (m) {
      if (m.type === 'attributes' && m.target && m.target.tagName === 'IMG') {
        hardenImg(m.target);
      } else if (m.addedNodes && m.addedNodes.length) {
        m.addedNodes.forEach(scanImgs);
      }
    });
  }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src']
  });
})();

/* Hero Stat Count-Up Animation (e.g. 0+ -> 500+) */
(function () {
  var counters = document.querySelectorAll('[data-count-to]');
  if (!counters.length) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function animateCounter(el) {
    if (el.__counted) return;
    el.__counted = true;
    var target = parseInt(el.getAttribute('data-count-to') || '0', 10);
    var suffix = el.getAttribute('data-count-suffix') || '';
    if (!target || reduce) {
      el.textContent = target + suffix;
      return;
    }
    var duration = 1600;
    var start = null;
    el.textContent = '0' + suffix;
    function step(ts) {
      if (!start) start = ts;
      var progress = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = target + suffix;
      }
    }
    requestAnimationFrame(step);
  }

  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.25 });
    counters.forEach(function (el) { io.observe(el); });
  } else {
    counters.forEach(animateCounter);
  }
})();
