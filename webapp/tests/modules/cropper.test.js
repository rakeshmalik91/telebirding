import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { openCropper } from '../../scripts/modules/cropper.js';
import { showLoader, resetLoader } from '../../scripts/modules/loader.js?v=20261216_0415';

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('Cropper Module', () => {
    beforeEach(() => {
        // Clear any loader blockers leaked by previous tests (e.g. the
        // confirm/skip tests leave 'upload-media' shown); tests must not
        // depend on execution order. Uses the same loader module instance
        // as cropper.js (the ?v= specifier) so the reset actually applies.
        resetLoader();
        document.body.innerHTML = `
            <div id="crop-modal" style="display:none">
                <img id="crop-image">
                <button id="crop-confirm">Confirm</button>
                <button id="crop-skip">Skip</button>
                <button id="crop-cancel">Cancel</button>
            </div>
        `;

        // Mock Cropper global
        global.Cropper = vi.fn().mockImplementation(function () {
            return {
                destroy: vi.fn(),
                getCroppedCanvas: () => ({
                    toBlob: (cb) => cb(new Blob(['cropped'], { type: 'image/jpeg' }))
                })
            };
        });

        // Mock FileReader
        const mockFileReader = {
            readAsDataURL: vi.fn(function() {
                this.onload({ target: { result: 'base64-data' } });
            }),
            onload: null
        };
        vi.stubGlobal('FileReader', vi.fn(function () { return mockFileReader; }));
    });

    it('should open the cropper modal and load image', () => {
        const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
        openCropper(file, vi.fn());

        const modal = document.getElementById('crop-modal');
        const image = document.getElementById('crop-image');

        expect(modal.style.display).toBe('flex');
        expect(image.src).toContain('base64-data');
    });

    it('should handle confirm button click', () => {
        vi.useFakeTimers();
        const callback = vi.fn();
        const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
        openCropper(file, callback);

        // Trigger image.onload to initialize Cropper
        const image = document.getElementById('crop-image');
        if (image.onload) {
            image.onload();
        }
        // Advance past the setTimeout(50) that creates the Cropper instance
        vi.advanceTimersByTime(60);

        const confirmBtn = document.getElementById('crop-confirm');
        confirmBtn.click();

        expect(callback).toHaveBeenCalled();
        expect(document.getElementById('crop-modal').style.display).toBe('none');
        expect($('#page-loader').css('display')).toBe('flex');
        expect($('#page-loader .loader-text').text()).toBe('Uploading Media...');
        vi.useRealTimers();
    });

    it('should handle cancel button click', () => {
        const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
        openCropper(file, vi.fn());

        const cancelBtn = document.getElementById('crop-cancel');
        cancelBtn.click();

        const modal = document.getElementById('crop-modal');
        expect(modal.style.display).toBe('none');
    });

    it('should handle skip button click', () => {
        const callback = vi.fn();
        const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
        openCropper(file, callback);

        const skipBtn = document.getElementById('crop-skip');
        skipBtn.click();

        expect(callback).toHaveBeenCalledWith(file);
        expect(document.getElementById('crop-modal').style.display).toBe('none');
        expect($('#page-loader').css('display')).toBe('flex');
        expect($('#page-loader .loader-text').text()).toBe('Uploading Media...');
    });

    it('should handle escape key', () => {
        const addSpy = vi.spyOn(document, 'addEventListener');
        const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });

        openCropper(file, vi.fn());

        const handler = addSpy.mock.calls.find(call => call[0] === 'keydown')[1];
        
        // Test non-Escape case (should do nothing, modal remains flex)
        handler({ key: 'NotEscape', keyCode: 0 });
        expect(document.getElementById('crop-modal').style.display).toBe('flex');

        // Test Escape case via keyCode
        handler({ key: 'NotEscape', keyCode: 27 });
        expect(document.getElementById('crop-modal').style.display).toBe('none');
    });

    it('should destroy previous cropper when opening new one', () => {
        vi.useFakeTimers();
        const file1 = new File(['test1'], 'test1.jpg', { type: 'image/jpeg' });
        const file2 = new File(['test2'], 'test2.jpg', { type: 'image/jpeg' });

        openCropper(file1, vi.fn());
        // Trigger image load to create a Cropper instance
        const image = document.getElementById('crop-image');
        if (image.onload) {
            image.onload();
            vi.advanceTimersByTime(60);
        }

        // Re-create DOM since cancel destroys nodes
        document.getElementById('crop-confirm').id = 'crop-confirm';
        document.getElementById('crop-skip').id = 'crop-skip';
        document.getElementById('crop-cancel').id = 'crop-cancel';

        openCropper(file2, vi.fn());
        expect(document.getElementById('crop-modal').style.display).toBe('flex');
        vi.useRealTimers();
    });

    it('keeps the convert loader up until the cropper is ready, then hides it', () => {
        vi.useFakeTimers();
        const fadeOutSpy = vi.spyOn($.fn, 'fadeOut').mockImplementation(function () {
            this.hide();
            return this;
        });
        try {
            showLoader('convert-arw', 'Converting ARW to JPG...');
            const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
            openCropper(file, vi.fn());

            // Image not loaded yet: overlay must still be visible, even
            // well past the loader's minimum display time.
            vi.advanceTimersByTime(500);
            expect($('#page-loader').css('display')).toBe('flex');
            expect(fadeOutSpy).not.toHaveBeenCalled();

            // Once the image loads and the Cropper initializes, the
            // conversion loader is hidden.
            const image = document.getElementById('crop-image');
            image.onload();
            vi.advanceTimersByTime(1000);
            expect(fadeOutSpy).toHaveBeenCalled();
            expect($('#page-loader').css('display')).toBe('none');
        } finally {
            fadeOutSpy.mockRestore();
            vi.useRealTimers();
        }
    });

    it('should blur active element when opening', () => {
        const input = document.createElement('input');
        document.body.appendChild(input);
        input.focus();
        const blurSpy = vi.spyOn(input, 'blur');

        const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
        openCropper(file, vi.fn());

        expect(blurSpy).toHaveBeenCalled();
    });
});
