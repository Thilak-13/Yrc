// JavaScript for YRC Easwari Engineering College Website

document.addEventListener('DOMContentLoaded', () => {
  initScrollAnimations();
  initNavObserver();
  initStatsCounter();
  initEventFilter();
  initEventsTenureToggle();
  initCabinetToggle();
  initHeroCarousel();
});

/* ==========================================================================
   1. Scroll Reveal Animations
   ========================================================================== */
function initScrollAnimations() {
  const reveals = document.querySelectorAll('.reveal');
  
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('active');
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
  });

  reveals.forEach(el => revealObserver.observe(el));
}

/* ==========================================================================
   2. Active Navigation Section Observer
   ========================================================================== */
function initNavObserver() {
  const navLinks = document.querySelectorAll('.nav-link');
  const hasLocalAnchors = Array.from(navLinks).some(link => {
    const href = link.getAttribute('href');
    return href && href.startsWith('#');
  });
  
  if (!hasLocalAnchors) return;

  const sections = document.querySelectorAll('section[id]');

  const navObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const id = entry.target.getAttribute('id');
        navLinks.forEach(link => {
          if (link.getAttribute('href') === `#${id}`) {
            link.classList.add('active-nav', 'text-red-600', 'font-semibold');
            link.classList.remove('text-slate-600');
          } else {
            link.classList.remove('active-nav', 'text-red-600', 'font-semibold');
            link.classList.add('text-slate-600');
          }
        });
      }
    });
  }, {
    threshold: 0.4,
    rootMargin: '-20% 0px -60% 0px'
  });

  sections.forEach(sec => navObserver.observe(sec));
}

/* ==========================================================================
   3. Stats Counter Animation
   ========================================================================== */
function initStatsCounter() {
  const statsSection = document.getElementById('statistics');
  if (!statsSection) return;

  const counters = statsSection.querySelectorAll('.counter-val');
  let animated = false;

  const countUp = () => {
    counters.forEach(counter => {
      const target = parseInt(counter.getAttribute('data-target'), 10);
      const suffix = counter.getAttribute('data-suffix') || '';
      let count = 0;
      const duration = 2000; // 2 seconds
      const increment = target / (duration / 16); // ~60fps

      const updateCount = () => {
        count += increment;
        if (count < target) {
          counter.innerText = Math.floor(count) + suffix;
          requestAnimationFrame(updateCount);
        } else {
          counter.innerText = target + suffix;
        }
      };
      updateCount();
    });
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !animated) {
        countUp();
        animated = true;
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.3 });

  observer.observe(statsSection);
}

/* ==========================================================================
   4. Events Filter Grid
   ========================================================================== */
function initEventFilter() {
  const tabButtons = document.querySelectorAll('.filter-tab');
  const eventCards = document.querySelectorAll('.event-card');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      // Active Button Styling
      tabButtons.forEach(t => {
        t.classList.remove('bg-red-600', 'text-white', 'shadow-md');
        t.classList.add('bg-white', 'text-slate-600', 'hover:bg-slate-100');
      });
      btn.classList.add('bg-red-600', 'text-white', 'shadow-md');
      btn.classList.remove('bg-white', 'text-slate-600', 'hover:bg-slate-100');

      const filter = btn.getAttribute('data-filter');
      
      // Animate cards transition
      eventCards.forEach(card => {
        const category = card.getAttribute('data-category');
        if (filter === 'all' || category === filter) {
          card.classList.remove('hidden-card');
          setTimeout(() => {
            card.style.display = 'flex';
            card.style.opacity = '1';
            card.style.transform = 'scale(1)';
          }, 50);
        } else {
          card.style.opacity = '0';
          card.style.transform = 'scale(0.95)';
          card.classList.add('hidden-card');
          setTimeout(() => {
            card.style.display = 'none';
          }, 300);
        }
      });
    });
  });
}

/* ==========================================================================
   4b. Events Tenure Toggle (2025-26, 2024-25, 2023-24)
   ========================================================================== */
function initEventsTenureToggle() {
  const toggleEvents2526Btn = document.getElementById('toggle-events-2025-26');
  const toggleEvents2425Btn = document.getElementById('toggle-events-2024-25');
  const toggleEvents2324Btn = document.getElementById('toggle-events-2023-24');
  const grid2526 = document.getElementById('events-grid-25-26');
  const grid2425 = document.getElementById('events-grid-24-25');
  const grid2324 = document.getElementById('events-grid-23-24');
  const descText = document.getElementById('events-description-text');

  if (!toggleEvents2526Btn && !toggleEvents2425Btn && !toggleEvents2324Btn) return;

  const resetCategoryFilter = () => {
    const allTabBtn = document.querySelector('.filter-tab[data-filter="all"]');
    if (allTabBtn) {
      allTabBtn.click();
    }
  };

  const setTenure = (activeBtn, activeGrid, tenureText) => {
    const buttons = [toggleEvents2526Btn, toggleEvents2425Btn, toggleEvents2324Btn];
    const grids = [grid2526, grid2425, grid2324];

    buttons.forEach(btn => {
      if (!btn) return;
      if (btn === activeBtn) {
        btn.className = 'px-5 py-2.5 bg-[#4a040d] text-[#ebd86e] font-extrabold rounded-xl text-sm transition shadow-sm';
      } else {
        btn.className = 'px-5 py-2.5 text-slate-600 font-semibold rounded-xl text-sm transition hover:bg-slate-200/50';
      }
    });

    grids.forEach(g => {
      if (!g) return;
      if (g === activeGrid) {
        g.classList.remove('hidden');
        g.querySelectorAll('.reveal').forEach(el => el.classList.add('active'));
      } else {
        g.classList.add('hidden');
      }
    });

    if (descText) {
      descText.innerText = `Discover YRC Easwari Engineering College's events and campaigns spanning the academic term ${tenureText}.`;
    }

    resetCategoryFilter();
  };

  if (toggleEvents2526Btn) {
    toggleEvents2526Btn.addEventListener('click', () => setTenure(toggleEvents2526Btn, grid2526, '2025-2026'));
  }
  if (toggleEvents2425Btn) {
    toggleEvents2425Btn.addEventListener('click', () => setTenure(toggleEvents2425Btn, grid2425, '2024-2025'));
  }
  if (toggleEvents2324Btn) {
    toggleEvents2324Btn.addEventListener('click', () => setTenure(toggleEvents2324Btn, grid2324, '2023-2024'));
  }
}

/* ==========================================================================
   5. Cabinet Toggle (Current vs Past)
   ========================================================================== */
function initCabinetToggle() {
  const toggleCurrentBtn = document.getElementById('toggle-current-team');
  const togglePastBtn = document.getElementById('toggle-past-team');
  const team2026 = document.getElementById('team-2026-2027');
  const teamPast = document.getElementById('team-past-cabinets');

  if (!toggleCurrentBtn || !togglePastBtn || !team2026 || !teamPast) return;

  toggleCurrentBtn.addEventListener('click', () => {
    // Buttons styling
    toggleCurrentBtn.className = 'px-5 py-2.5 bg-[#4a040d] text-[#ebd86e] font-extrabold rounded-xl text-sm transition shadow-sm';
    togglePastBtn.className = 'px-5 py-2.5 text-slate-600 font-semibold rounded-xl text-sm transition hover:bg-slate-200/50';

    // Section Visibility
    teamPast.classList.add('hidden');
    team2026.classList.remove('hidden');
    team2026.querySelectorAll('.reveal').forEach(el => el.classList.add('active'));
  });

  togglePastBtn.addEventListener('click', () => {
    // Buttons styling
    togglePastBtn.className = 'px-5 py-2.5 bg-[#4a040d] text-[#ebd86e] font-extrabold rounded-xl text-sm transition shadow-sm';
    toggleCurrentBtn.className = 'px-5 py-2.5 text-slate-600 font-semibold rounded-xl text-sm transition hover:bg-slate-200/50';

    // Section Visibility
    team2026.classList.add('hidden');
    teamPast.classList.remove('hidden');
    teamPast.querySelectorAll('.reveal').forEach(el => el.classList.add('active'));
  });
}

/* ==========================================================================
   7. Hero Section 5-Image Past Events Carousel
   ========================================================================== */
function initHeroCarousel() {
  const slides = document.querySelectorAll('.hero-carousel-slide');
  const dots = document.querySelectorAll('.hero-carousel-dot');
  const prevBtn = document.getElementById('hero-carousel-prev');
  const nextBtn = document.getElementById('hero-carousel-next');
  const carouselContainer = document.getElementById('hero-carousel');

  if (!slides.length || !carouselContainer) return;

  let currentSlide = 0;
  let slideInterval = null;

  function showSlide(index) {
    slides.forEach((slide, i) => {
      if (i === index) {
        slide.classList.remove('opacity-0', 'pointer-events-none');
        slide.classList.add('opacity-100', 'z-10');
      } else {
        slide.classList.remove('opacity-100', 'z-10');
        slide.classList.add('opacity-0', 'pointer-events-none');
      }
    });

    dots.forEach((dot, i) => {
      if (i === index) {
        dot.classList.add('bg-[#ebd86e]', 'w-6');
        dot.classList.remove('bg-white/40', 'w-2');
      } else {
        dot.classList.remove('bg-[#ebd86e]', 'w-6');
        dot.classList.add('bg-white/40', 'w-2');
      }
    });

    currentSlide = index;
  }

  function nextSlide() {
    let next = (currentSlide + 1) % slides.length;
    showSlide(next);
  }

  function prevSlide() {
    let prev = (currentSlide - 1 + slides.length) % slides.length;
    showSlide(prev);
  }

  function startTimer() {
    stopTimer();
    slideInterval = setInterval(nextSlide, 3500);
  }

  function stopTimer() {
    if (slideInterval) clearInterval(slideInterval);
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', (e) => {
      e.preventDefault();
      nextSlide();
      startTimer();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', (e) => {
      e.preventDefault();
      prevSlide();
      startTimer();
    });
  }

  dots.forEach((dot, i) => {
    dot.addEventListener('click', (e) => {
      e.preventDefault();
      showSlide(i);
      startTimer();
    });
  });

  carouselContainer.addEventListener('mouseenter', stopTimer);
  carouselContainer.addEventListener('mouseleave', startTimer);

  // Initialize
  showSlide(0);
  startTimer();
}
