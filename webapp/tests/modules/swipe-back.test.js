import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Constants from '../../scripts/modules/constants.js';
import State from '../../scripts/modules/public/state.js';
import {
    isSwipeBackExcludedPage,
    isSwipeBackExcludedTarget,
    isSwipeBackGesture,
    initSwipeBack
} from '../../scripts/modules/public/swipe-back.js';

function touchEvent(type, touches, changedTouches) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    event.touches = touches;
    event.changedTouches = changedTouches;
    return event;
}

function swipeRightOn(element, { fromX = 100, fromY = 200, toX = 260, toY = 210 } = {}) {
    element.dispatchEvent(touchEvent('touchstart', [{ clientX: fromX, clientY: fromY }], [{ clientX: fromX, clientY: fromY }]));
    element.dispatchEvent(touchEvent('touchend', [], [{ clientX: toX, clientY: toY }]));
}

describe('Swipe-back (touch swipe right to go back)', () => {
    let cleanup = null;
    let navigateBack;

    beforeEach(() => {
        document.body.innerHTML = `
            <div class="page-content"><p>Plain content</p></div>
            <input type="text" class="filter-input" />
            <div class="sighting-image-carousal"><div class="sighting-image-scroll"><img /></div></div>
            <div class="featured"><div class="images"></div></div>
            <div class="leaflet-container"></div>
        `;
        navigateBack = vi.fn();
        cleanup = initSwipeBack({ navigateBack });
    });

    afterEach(() => {
        if (cleanup) cleanup();
        cleanup = null;
        // Do not leak the mutated current page into other tests/files.
        State.currentPage = Constants.HOME;
    });

    describe('isSwipeBackGesture', () => {
        it('accepts a clear left-to-right swipe', () => {
            expect(isSwipeBackGesture({ startX: 100, startY: 200, endX: 260, endY: 210, durationMs: 200 })).toBe(true);
        });

        it('rejects right-to-left, short, vertical-dominant and slow gestures', () => {
            expect(isSwipeBackGesture({ startX: 260, startY: 200, endX: 100, endY: 210, durationMs: 200 })).toBe(false);
            expect(isSwipeBackGesture({ startX: 100, startY: 200, endX: 140, endY: 205, durationMs: 200 })).toBe(false);
            expect(isSwipeBackGesture({ startX: 100, startY: 200, endX: 220, endY: 420, durationMs: 200 })).toBe(false);
            expect(isSwipeBackGesture({ startX: 100, startY: 200, endX: 260, endY: 210, durationMs: 5000 })).toBe(false);
        });

        it('rejects missing coordinates', () => {
            expect(isSwipeBackGesture({ startX: 100 })).toBe(false);
            expect(isSwipeBackGesture()).toBe(false);
        });
    });

    describe('isSwipeBackExcludedPage', () => {
        it('excludes the home page and the archive/feed and other archive-like grid pages', () => {
            expect(isSwipeBackExcludedPage(Constants.HOME)).toBe(true);
            expect(isSwipeBackExcludedPage(Constants.ARCHIVE)).toBe(true);
            expect(isSwipeBackExcludedPage(Constants.EXPLORE_PAGE)).toBe(true);
            expect(isSwipeBackExcludedPage(Constants.MAP)).toBe(true);
            expect(isSwipeBackExcludedPage('f')).toBe(true);
        });

        it('allows non-grid pages', () => {
            expect(isSwipeBackExcludedPage(Constants.EXPLORE_MENU)).toBe(false);
            expect(isSwipeBackExcludedPage(Constants.MAP_MENU)).toBe(false);
            expect(isSwipeBackExcludedPage(Constants.STORIES)).toBe(false);
            expect(isSwipeBackExcludedPage(Constants.ABOUT)).toBe(false);
        });
    });

    describe('isSwipeBackExcludedTarget', () => {
        it('excludes form fields, carousals, featured carousel and the map', () => {
            expect(isSwipeBackExcludedTarget(document.querySelector('.filter-input'))).toBe(true);
            expect(isSwipeBackExcludedTarget(document.querySelector('.sighting-image-scroll img'))).toBe(true);
            expect(isSwipeBackExcludedTarget(document.querySelector('.featured .images'))).toBe(true);
            expect(isSwipeBackExcludedTarget(document.querySelector('.leaflet-container'))).toBe(true);
        });

        it('allows plain page content', () => {
            expect(isSwipeBackExcludedTarget(document.querySelector('.page-content p'))).toBe(false);
            expect(isSwipeBackExcludedTarget(null)).toBe(false);
        });
    });

    describe('touch handlers', () => {
        it('navigates back on a right swipe on a non-archive page', () => {
            State.currentPage = Constants.STORIES;
            swipeRightOn(document.querySelector('.page-content p'));
            expect(navigateBack).toHaveBeenCalledTimes(1);
        });

        it('navigates back on explore menu, map menu and about pages', () => {
            for (const page of [Constants.EXPLORE_MENU, Constants.MAP_MENU, Constants.ABOUT]) {
                navigateBack.mockClear();
                State.currentPage = page;
                swipeRightOn(document.querySelector('.page-content p'));
                expect(navigateBack).toHaveBeenCalledTimes(1);
            }
        });

        it('does not navigate back on the home page or archive-like grid pages', () => {
            for (const page of [Constants.HOME, Constants.ARCHIVE, Constants.EXPLORE_PAGE, Constants.MAP]) {
                navigateBack.mockClear();
                State.currentPage = page;
                swipeRightOn(document.querySelector('.page-content p'));
                expect(navigateBack).not.toHaveBeenCalled();
            }
        });

        it('does not navigate back for vertical scrolling or short swipes', () => {
            State.currentPage = Constants.STORIES;
            swipeRightOn(document.querySelector('.page-content p'), { fromX: 100, fromY: 200, toX: 130, toY: 500 });
            swipeRightOn(document.querySelector('.page-content p'), { fromX: 100, fromY: 200, toX: 135, toY: 205 });
            expect(navigateBack).not.toHaveBeenCalled();
        });

        it('does not navigate back when the swipe starts on a carousel or input', () => {
            State.currentPage = Constants.STORIES;
            swipeRightOn(document.querySelector('.sighting-image-scroll img'));
            swipeRightOn(document.querySelector('.filter-input'));
            expect(navigateBack).not.toHaveBeenCalled();
        });

        it('does not react to mouse drags (touch only)', () => {
            State.currentPage = Constants.STORIES;
            const el = document.querySelector('.page-content p');
            el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 200 }));
            el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 320, clientY: 200 }));
            expect(navigateBack).not.toHaveBeenCalled();
        });

        it('ignores multi-touch gestures and cancelled touches', () => {
            State.currentPage = Constants.STORIES;
            const el = document.querySelector('.page-content p');
            el.dispatchEvent(touchEvent('touchstart', [{ clientX: 100, clientY: 200 }, { clientX: 110, clientY: 210 }], [{ clientX: 100, clientY: 200 }]));
            el.dispatchEvent(touchEvent('touchend', [], [{ clientX: 320, clientY: 200 }]));
            expect(navigateBack).not.toHaveBeenCalled();

            el.dispatchEvent(touchEvent('touchstart', [{ clientX: 100, clientY: 200 }], [{ clientX: 100, clientY: 200 }]));
            el.dispatchEvent(touchEvent('touchcancel', [], []));
            el.dispatchEvent(touchEvent('touchend', [], [{ clientX: 320, clientY: 200 }]));
            expect(navigateBack).not.toHaveBeenCalled();
        });

        it('suppresses the synthetic click following a swipe-back', () => {
            State.currentPage = Constants.EXPLORE_MENU;
            const onClick = vi.fn();
            const item = document.createElement('div');
            item.addEventListener('click', onClick);
            document.querySelector('.page-content').appendChild(item);

            swipeRightOn(item);
            expect(navigateBack).toHaveBeenCalledTimes(1);

            const click = new Event('click', { bubbles: true, cancelable: true });
            item.dispatchEvent(click);
            expect(onClick).not.toHaveBeenCalled();
            expect(click.defaultPrevented).toBe(true);
        });
    });
});
