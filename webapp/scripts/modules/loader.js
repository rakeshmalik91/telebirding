let _pageLoaderShownAt = 0;
const PAGE_LOADER_MIN_MS = 150;
let _loaderBlockers = new Set();
// Tracks whether showLoader() has made the overlay visible and no fade-out
// has been initiated yet. Lets hideLoader() be a no-op when the loader was
// never shown (instead of fading out an already-hidden element based on a
// stale _pageLoaderShownAt), and makes resetLoader() fully deterministic.
let _loaderVisible = false;

export function ensurePageLoader() {
    if (jQuery('#page-loader').length) return;
    const loaderHtml = '<div id="page-loader" aria-hidden="true"><div class="page-loader-overlay"></div><div class="loader-content"><div class="loader-binoculars"><div class="barrel"></div><div class="connector"></div><div class="barrel"></div></div><div class="loader-text"></div></div></div>';
    jQuery('body').append(loaderHtml);
}

export function resetLoader() {
    _loaderBlockers.clear();
    _pageLoaderShownAt = 0;
    _loaderVisible = false;
}

/**
 * Resolves after the browser has had a chance to paint the loader shown by
 * showLoader(). showLoader() only forces layout (reflow), not a paint, so
 * heavy synchronous work started immediately afterwards (e.g. converting a
 * large ARW file) blocks the main thread before the overlay ever becomes
 * visible. Awaiting this (double requestAnimationFrame, with a timer
 * fallback) yields to the browser so the overlay is actually on screen —
 * and its CSS animation can run — before that work begins.
 */
export function flushLoaderPaint() {
    return new Promise((resolve) => {
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => resolve());
            });
        } else {
            setTimeout(resolve, 16);
        }
    });
}

export function showLoader(key, text) {
    if (key) _loaderBlockers.add(key);
    ensurePageLoader();

    // Update text if provided
    if (text) {
        jQuery('#page-loader .loader-text').text(text).show();
    } else {
        jQuery('#page-loader .loader-text').hide();
    }

    const loader = jQuery('#page-loader');
    loader.show().css('display', 'flex');
    // Force reflow/repaint for iOS
    if (loader[0]) void loader[0].offsetHeight;

    _pageLoaderShownAt = Date.now();
    _loaderVisible = true;
}

export function hideLoader(key) {
    if (key) _loaderBlockers.delete(key);
    if (_loaderBlockers.size > 0) return;
    if (!_loaderVisible) return;

    const elapsed = Date.now() - (_pageLoaderShownAt || 0);
    const remaining = PAGE_LOADER_MIN_MS - elapsed;
    if (remaining > 0) {
        setTimeout(function () {
            if (_loaderBlockers.size === 0 && _loaderVisible) {
                _loaderVisible = false;
                jQuery('#page-loader').fadeOut(150);
                _pageLoaderShownAt = 0;
            }
        }, remaining);
    } else {
        _loaderVisible = false;
        jQuery('#page-loader').fadeOut(150);
        _pageLoaderShownAt = 0;
    }
}
