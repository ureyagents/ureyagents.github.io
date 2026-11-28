/*!
 * Table-of-contents navigation from the Clarity template, adapted for the Urey project page.
 * Source: Clarity: A Minimalist Website Template for AI Research, by Shikun Liu
 *   https://shikun.io/projects/clarity  (repository lorenmt/clarity-template, commit 8dc732f)
 * Licensed CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Modified:
 *   - Font Awesome icon font replaced by inline SVG icons (Font Awesome Free, CC BY 4.0)
 *   - opaque panel (no translucent blur); keyboard access to the contents entries
 *   - the current section is detected 90 px below the top edge, so the heading under the bar counts
 */
document.addEventListener('DOMContentLoaded', function() {
    const style = document.createElement('style');
    style.textContent = `
        .nav-container {
            position: fixed;
            z-index: 1000;
        }

        /* Desktop styles */
        @media (min-width: 768px) {
            .nav-container {
                position: fixed;
                left: 20px;
                top: 5%;
                transform: translateY(-5%) translateX(5%);
                padding: 15px;
                border-radius: 12px;
                background: #ffffff;
                border: 1px solid #e3e5e8;
                opacity: 0;
                pointer-events: none;
                max-width: 300px;
                width: 300px;
                display: flex;
                flex-direction: column;
            }

            .nav-container.visible {
                opacity: 1;
                pointer-events: all;
                transition: all 1.3s ease;
            }

            .nav-container.collapsed {
                width: auto;
                min-width: 50px;
            }

            .nav-container.collapsed .nav-list {
                display: none;
            }

            .desktop-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
            }

            .nav-container.collapsed .desktop-header {
                padding: 0;
            }

            .nav-container:not(.collapsed) .desktop-header {
                padding-bottom: 10px;
            }

            .nav-container.collapsed .current-section {
                display: block;
                flex-grow: 1;
                font-size: 14px;
                font-family: 'Poppins', sans-serif;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                opacity: 0.7;
                margin: 0 5px;
            }

            .nav-container:not(.collapsed) .desktop-header .current-section {
                display: none;
            }

            .nav-collapse {
                background: none;
                border: none;
                cursor: pointer;
                padding: 5px;
                margin: 0;
                opacity: 0.3;
                transition: opacity 0.2s ease;
                flex-shrink: 0;
            }

            .nav-collapse:hover {
                opacity: 1;
            }

            .expand-icon {
                display: none;
            }

            .nav-container svg.ic {
                width: 14px;
                height: 14px;
                display: block;
            }

            .collapsed .expand-icon {
                display: block;
            }

            .collapsed .collapse-icon {
                display: none;
            }

            .nav-header {
                display: none !important;
            }

            .nav-list {
                list-style: none;
                padding: 0;
                margin: 0;
                overflow-y: auto;
                max-height: 70vh;
            }

            .nav-item {
                margin: 10px 0;
                cursor: pointer;
                color: #666;
                transition: color 0.3s ease;
                font-size: 14px;
            }

            .nav-item.h2 {
                padding-left: 15px;
                font-size: 12px;
                margin: 5px 0;
            }

            .nav-item.active {
                color: #000;
                font-weight: 500;
            }
        }

        .nav-container .nav-close svg.ic {
            width: 16px;
            height: 16px;
            display: block;
        }

        /* Mobile styles */
        @media (max-width: 767px) {
            .nav-container {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                width: 100%;
                background: #ffffff;
                border-bottom: 1px solid #e3e5e8;
                transform: translateY(-100%);
                transition: transform 0.3s ease;
                height: auto;
            }

            .nav-container.visible {
                transform: translateY(0);
            }

            .nav-container.expanded {
                height: 100vh;
                background: #ffffff;
            }

            .nav-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 15px 20px;
                border-bottom: 1px solid rgba(0, 0, 0, 0.1);
            }

            .current-section {
                font-size: 14px;
                font-weight: 500;
                color: #000;
                font-family: 'Poppins', sans-serif;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                max-width: calc(100% - 40px);
            }

            .nav-close {
                display: none;
                cursor: pointer;
            }

            @media (min-width: 768px) {
                .nav-header {
                    display: none;
                }
            }

            .expanded .nav-close {
                display: block;
            }

            .nav-list {
                display: none;
                list-style: none;
                padding: 20px;
                margin: 0;
                max-height: calc(100vh - 60px);
                overflow-y: auto;
            }

            .expanded .nav-list {
                display: block;
            }

            .nav-item {
                padding: 15px 0;
                cursor: pointer;
                color: #666;
                transition: color 0.3s ease;
                font-size: 16px;
                border-bottom: 1px solid rgba(0, 0, 0, 0.1);
            }

            .nav-item.h2 {
                padding-left: 20px;
                font-size: 14px;
                border-bottom: 1px solid rgba(0, 0, 0, 0.05);
            }

            .nav-item.active {
                color: #000;
                font-weight: 500;
            }

            .desktop-header {
                display: none;
            }
        }
    `;
    document.head.appendChild(style);

    const nav = document.createElement('nav');
    nav.className = 'nav-container collapsed';
    nav.innerHTML = `
        <div class="nav-header">
            <span class="current-section"></span>
            <span class="nav-close" role="button" aria-label="Close contents"><svg class="ic" viewBox="0 0 384 512" aria-hidden="true" focusable="false"><path fill="currentColor" d="M55.1 73.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3L147.2 256 9.9 393.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L192.5 301.3 329.9 438.6c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L237.8 256 375.1 118.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L192.5 210.7 55.1 73.4z"/></svg></span>
        </div>
        <div class="desktop-header">
            <span class="current-section"></span>
            <button class="nav-collapse" type="button" aria-label="Show or hide contents">
                <span class="expand-icon"><svg class="ic" viewBox="0 0 384 512" aria-hidden="true" focusable="false"><path fill="currentColor" d="M169.4 374.6c12.5 12.5 32.8 12.5 45.3 0l160-160c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L192 306.7 54.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l160 160z"/></svg></span>
                <span class="collapse-icon"><svg class="ic" viewBox="0 0 576 512" aria-hidden="true" focusable="false"><path fill="currentColor" d="M9.4 233.4c-12.5 12.5-12.5 32.8 0 45.3l128 128c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L109.3 288 544 288c17.7 0 32-14.3 32-32s-14.3-32-32-32l-434.7 0 73.4-73.4c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0l-128 128z"/></svg></span>
            </button>
        </div>
        <ul class="nav-list"></ul>
    `;
    document.body.appendChild(nav);

    // Get all h1 and h2 elements within container blog main and populate the navbar
    const h1Elements = Array.from(document.querySelectorAll('.container.blog.main h1'));
    const navList = nav.querySelector('.nav-list');
    
    function resetNavbarState() {
        nav.classList.remove('expanded');
        document.body.style.overflow = '';
    }

    h1Elements.forEach((h1) => {
        // Add h1 element
        const h1Item = document.createElement('li');
        h1Item.className = 'nav-item h1';
        h1Item.textContent = h1.textContent.trim();
        h1Item.tabIndex = 0;
        h1Item.setAttribute('role', 'link');
        h1Item.addEventListener('click', () => {
            h1.scrollIntoView({ behavior: 'smooth' });
            if (window.innerWidth < 768) {
                resetNavbarState();
            }
        });
        navList.appendChild(h1Item);

        // Find all h2 elements until the next h1
        let nextElement = h1.nextElementSibling;
        while (nextElement && nextElement.tagName !== 'H1') {
            if (nextElement.tagName === 'H2') {
                const h2Element = nextElement; // Store reference for closure
                const h2Item = document.createElement('li');
                h2Item.className = 'nav-item h2';
                h2Item.textContent = h2Element.textContent.trim();
                h2Item.tabIndex = 0;
                h2Item.setAttribute('role', 'link');
                h2Item.addEventListener('click', () => {
                    h2Element.scrollIntoView({ behavior: 'smooth' });
                    if (window.innerWidth < 768) {
                        resetNavbarState();
                    }
                });
                navList.appendChild(h2Item);
            }
            nextElement = nextElement.nextElementSibling;
        }
    });

    // Keyboard access: Enter or Space on a contents entry acts like a click.
    navList.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('nav-item')) {
            e.preventDefault();
            e.target.click();
        }
    });

    // Collapse button handling for desktop
    const collapseBtn = nav.querySelector('.nav-collapse');
    collapseBtn.addEventListener('click', () => {
        if (window.innerWidth >= 768) {
            nav.classList.toggle('collapsed');
        }
    });

    // Mobile navigation toggle
    const navHeader = nav.querySelector('.nav-header');
    const closeBtn = nav.querySelector('.nav-close');

    navHeader.addEventListener('click', (e) => {
        if (window.innerWidth < 768 && e.target !== closeBtn) {
            nav.classList.toggle('expanded');
            document.body.style.overflow = nav.classList.contains('expanded') ? 'hidden' : '';
        }
    });



    // Scroll handling
    let lastScrollTop = 0;
    let ticking = false;

    function updateNavbar() {
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
        const windowHeight = window.innerHeight;
        const isMobile = window.innerWidth < 768;

        // Find the active section based on page segments
        let activeH1 = null;
        let activeH2 = null;
        const scrollPosition = window.scrollY + 90; // offset so the heading just under the contents bar counts as current

        // Find active H1 section
        h1Elements.forEach((h1, index) => {
            const currentPos = h1.offsetTop;
            const nextH1 = h1Elements[index + 1];
            const nextPos = nextH1 ? nextH1.offsetTop : document.documentElement.scrollHeight;

            if (scrollPosition >= currentPos && scrollPosition < nextPos) {
                activeH1 = h1;
                
                // Find active H2 within this H1 section
                let nextElement = h1.nextElementSibling;
                while (nextElement && (nextH1 === null || nextElement !== nextH1)) {
                    if (nextElement.tagName === 'H2') {
                        const h2Pos = nextElement.offsetTop;
                        let nextH2Pos;
                        
                        // Find the next position to compare against
                        let tempNext = nextElement.nextElementSibling;
                        while (tempNext && tempNext.tagName !== 'H2' && tempNext !== nextH1) {
                            tempNext = tempNext.nextElementSibling;
                        }
                        
                        if (tempNext && tempNext.tagName === 'H2') {
                            nextH2Pos = tempNext.offsetTop;
                        } else if (nextH1) {
                            nextH2Pos = nextH1.offsetTop;
                        } else {
                            nextH2Pos = document.documentElement.scrollHeight;
                        }

                        if (scrollPosition >= h2Pos && scrollPosition < nextH2Pos) {
                            activeH2 = nextElement;
                        }
                    }
                    nextElement = nextElement.nextElementSibling;
                }
            }
        });

        // Update active states and section displays
        const navItems = nav.querySelectorAll('.nav-item');
        const currentSections = nav.querySelectorAll('.current-section');
        
        if (activeH1) {
            navItems.forEach((item) => {
                if ((item.classList.contains('h1') && activeH1.textContent.trim() === item.textContent) ||
                    (item.classList.contains('h2') && activeH2 && activeH2.textContent.trim() === item.textContent)) {
                    item.classList.add('active');
                } else {
                    item.classList.remove('active');
                }
            });

            // Update all current section displays
            const displayText = activeH2 
                ? `${activeH1.textContent.trim()} > ${activeH2.textContent.trim()}`
                : activeH1.textContent.trim();
                
            currentSections.forEach(section => {
                section.textContent = displayText;
            });
            
            nav.classList.add('has-active');
        } else {
            navItems.forEach(item => item.classList.remove('active'));
            currentSections.forEach(section => {
                section.textContent = '';
            });
            nav.classList.remove('has-active');
        }

        // Special handling for visibility
        const firstH1 = h1Elements[0];
        const firstH1Passed = firstH1 && window.scrollY + 10 >= firstH1.offsetTop;
        
        // Handle visibility
        if (isMobile) {
            if (!nav.classList.contains('expanded')) {
                if (!firstH1Passed) {
                    nav.classList.remove('visible');
                } else {
                    if (scrollTop > lastScrollTop) {
                        if (scrollTop > 50) {
                            nav.classList.remove('visible');
                        }
                    } else {
                        nav.classList.add('visible');
                    }
                }
            }
        } else {
            if (!firstH1Passed) {
                nav.classList.remove('visible');
            } else {
                nav.classList.add('visible');
            }
        }

        lastScrollTop = scrollTop;
        ticking = false;
    }

    window.addEventListener('scroll', () => {
        if (!ticking) {
            window.requestAnimationFrame(() => {
                updateNavbar();
            });
            ticking = true;
        }
    });

    updateNavbar();
});