import Constants from '../constants.js';
import State from './state.js';

/**
 * Touch swipe (left -> right) to go back, for the public website.
 *
 * A rightward swipe anywhere on a page navigates back (history.back()),
 * except on archive-like grid pages and except when the swipe starts on
 * interactive / horizontally-scrollable content whose own touch handling
 * must win (image carousals, the map, preview pane, form fields, ...).
 * Only real touch input is handled: this listens to touch events only,
 * never to mouse/pointer drags, so desktop mouse users are unaffected.
 */

// Pages that render the sightings grid (.sightings-list, see router.js
// VIEW_STATES): the feed and the pages that reuse the same grid layout.
// Swiping right there scrolls sighting carousals / the feed, so it must
// not navigate back. 'f' is the legacy alias for the feed page.
// The home page is excluded as well: it is the root page, so there is
// no in-app page to go back to from there.
export const SWIPE_BACK_EXCLUDED_PAGES = [
    Constants.HOME,
    Constants.ARCHIVE,
    Constants.EXPLORE_PAGE,
    Constants.MAP,
    'f'
];

// Elements whose own touch behaviour takes precedence over swipe-back.
export const SWIPE_BACK_EXCLUDED_SELECTOR = [
    'input',
    'textarea',
    'select',
    '[contenteditable="true"]',
    '[data-no-swipe-back]',
    '.sighting-image-scroll',
    '.sighting-image-carousal',
    '.featured',
    '.preview-wrapper',
    '.preview-image',
    '.preview-image-desc',
    '.overlay',
    '.leaflet-container',
    '.right-pane',
    '.overlay-on-body',
    '.ss-wrapper',
    '.ss-dropdown',
    'video',
    'iframe',
    'canvas'
].join(', ');

export const SWIPE_BACK_MIN_DX_PX = 60;
export const SWIPE_BACK_MAX_DURATION_MS = 1000;
// The horizontal travel must dominate the vertical travel at least 2:1,
// so ordinary vertical scrolling / diagonal drags never trigger it.
export const SWIPE_BACK_HORIZONTAL_DOMINANCE = 2;
// A swipe can leave a synthetic click behind on the element it started
// on; swallow clicks for this long after navigating back so the tapped
// element cannot immediately navigate forwards again.
export const SWIPE_BACK_CLICK_SUPPRESSION_MS = 500;

export function isSwipeBackExcludedPage(page) {
    const currentPage = (page === undefined || page === null || page === '')
        ? State.currentPage
        : page;
    return SWIPE_BACK_EXCLUDED_PAGES.includes(currentPage);
}

export function isSwipeBackExcludedTarget(target) {
    if (!target) return false;
    let element = target;
    if (element.nodeType !== 1 && element.parentElement) {
        element = element.parentElement;
    }
    if (typeof element.closest === 'function') {
        return element.closest(SWIPE_BACK_EXCLUDED_SELECTOR) !== null;
    }
    // Fallback for targets without Element.closest: walk up manually.
    let node = element;
    while (node && node.nodeType === 1) {
        if (typeof node.matches === 'function' && node.matches(SWIPE_BACK_EXCLUDED_SELECTOR)) {
            return true;
        }
        node = node.parentElement;
    }
    return false;
}

export function isSwipeBackGesture({ startX, startY, endX, endY, durationMs } = {}) {
    if (![startX, startY, endX, endY].every(Number.isFinite)) return false;
    if (durationMs !== undefined && (!Number.isFinite(durationMs) || durationMs < 0 || durationMs > SWIPE_BACK_MAX_DURATION_MS)) {
        return false;
    }
    const dx = endX - startX;
    const dy = endY - startY;
    return dx >= SWIPE_BACK_MIN_DX_PX && dx >= SWIPE_BACK_HORIZONTAL_DOMINANCE * Math.abs(dy);
}

/**
 * Registers the swipe-back touch handlers on the document.
 * Returns a cleanup function that removes them. `navigateBack` and
 * `targetDocument` are injectable for tests.
 */
export function initSwipeBack({
    navigateBack = () => { window.history.back(); },
    targetDocument = (typeof document !== 'undefined' ? document : null)
} = {}) {
    if (!targetDocument || typeof targetDocument.addEventListener !== 'function') {
        return () => {};
    }

    let start = null;
    let suppressClicksUntil = 0;

    function onTouchStart(e) {
        start = null;
        if (!e.touches || e.touches.length !== 1) return;
        if (isSwipeBackExcludedPage() || isSwipeBackExcludedTarget(e.target)) return;
        const touch = e.touches[0];
        start = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    }

    function onTouchEnd(e) {
        if (!start) return;
        const startPoint = start;
        start = null;
        if (!e.changedTouches || e.changedTouches.length !== 1) return;
        if (isSwipeBackExcludedPage()) return;
        const touch = e.changedTouches[0];
        const isSwipe = isSwipeBackGesture({
            startX: startPoint.x,
            startY: startPoint.y,
            endX: touch.clientX,
            endY: touch.clientY,
            durationMs: Date.now() - startPoint.time
        });
        if (!isSwipe) return;
        suppressClicksUntil = Date.now() + SWIPE_BACK_CLICK_SUPPRESSION_MS;
        navigateBack();
    }

    function onTouchCancel() {
        start = null;
    }

    function onClickCapture(e) {
        if (Date.now() < suppressClicksUntil) {
            e.preventDefault();
            e.stopPropagation();
        }
    }

    const touchOptions = { passive: true };
    targetDocument.addEventListener('touchstart', onTouchStart, touchOptions);
    targetDocument.addEventListener('touchend', onTouchEnd, touchOptions);
    targetDocument.addEventListener('touchcancel', onTouchCancel, touchOptions);
    targetDocument.addEventListener('click', onClickCapture, true);

    return function cleanupSwipeBack() {
        targetDocument.removeEventListener('touchstart', onTouchStart, touchOptions);
        targetDocument.removeEventListener('touchend', onTouchEnd, touchOptions);
        targetDocument.removeEventListener('touchcancel', onTouchCancel, touchOptions);
        targetDocument.removeEventListener('click', onClickCapture, true);
        start = null;
    };
}
