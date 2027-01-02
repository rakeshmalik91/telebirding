import { describe, it, expect } from 'vitest';
import {
    applyFilters,
    DEFAULT_FILTERS,
    FILTER_SLIDERS,
    renderFilteredImage,
    buildCSSFilter
} from '../../scripts/modules/admin/image-filters.js';

function createImageData(w, h, r, g, b, a = 255) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = a;
    }
    return { width: w, height: h, data };
}

describe('Image Filters Module', () => {
    describe('DEFAULT_FILTERS', () => {
        it('contains all 12 filter keys at neutral values', () => {
            expect(DEFAULT_FILTERS.brightness).toBe(100);
            expect(DEFAULT_FILTERS.exposure).toBe(0);
            expect(DEFAULT_FILTERS.contrast).toBe(100);
            expect(DEFAULT_FILTERS.shadows).toBe(0);
            expect(DEFAULT_FILTERS.highlights).toBe(0);
            expect(DEFAULT_FILTERS.warmth).toBe(0);
            expect(DEFAULT_FILTERS.tint).toBe(0);
            expect(DEFAULT_FILTERS.dehaze).toBe(0);
            expect(DEFAULT_FILTERS.sharpness).toBe(0);
            expect(DEFAULT_FILTERS.saturation).toBe(100);
            expect(DEFAULT_FILTERS.vibrance).toBe(0);
        });
    });

    describe('FILTER_SLIDERS', () => {
        it('has exactly 11 slider definitions', () => {
            expect(FILTER_SLIDERS.length).toBe(11);
        });

        it('defines all required filter keys', () => {
            const keys = FILTER_SLIDERS.map(s => s.key);
            expect(keys).toEqual([
                'brightness', 'exposure', 'contrast', 'shadows', 'highlights',
                'warmth', 'tint', 'dehaze', 'sharpness', 'saturation', 'vibrance'
            ]);
        });

        it('each slider has required properties', () => {
            FILTER_SLIDERS.forEach(s => {
                expect(s).toHaveProperty('key');
                expect(s).toHaveProperty('label');
                expect(s).toHaveProperty('min');
                expect(s).toHaveProperty('max');
                expect(s).toHaveProperty('step');
                expect(s).toHaveProperty('default');
            });
        });
    });

    describe('applyFilters', () => {
        it('returns the same image data object', () => {
            const img = createImageData(2, 2, 100, 150, 200);
            const result = applyFilters(img, DEFAULT_FILTERS);
            expect(result).toBe(img);
        });

        it('leaves pixels unchanged with default filters', () => {
            const img = createImageData(2, 2, 100, 150, 200);
            const before = new Uint8ClampedArray(img.data);
            applyFilters(img, DEFAULT_FILTERS);
            expect(img.data).toEqual(before);
        });

        it('darkens image with brightness 0', () => {
            const img = createImageData(1, 1, 100, 100, 100);
            applyFilters(img, { ...DEFAULT_FILTERS, brightness: 0 });
            expect(img.data[0]).toBe(0);
            expect(img.data[1]).toBe(0);
            expect(img.data[2]).toBe(0);
        });

        it('brightens image with brightness 200', () => {
            const img = createImageData(1, 1, 50, 50, 50);
            applyFilters(img, { ...DEFAULT_FILTERS, brightness: 200 });
            expect(img.data[0]).toBe(100);
            expect(img.data[1]).toBe(100);
            expect(img.data[2]).toBe(100);
        });

        it('clamps pixels to 0-255', () => {
            const img = createImageData(1, 1, 200, 200, 200);
            applyFilters(img, { ...DEFAULT_FILTERS, brightness: 200 });
            expect(img.data[0]).toBe(255);
            expect(img.data[1]).toBe(255);
            expect(img.data[2]).toBe(255);
        });

        it('removes color with saturation 0', () => {
            const img = createImageData(1, 1, 100, 0, 0);
            applyFilters(img, { ...DEFAULT_FILTERS, saturation: 0 });
            const lum = Math.round(0.299 * 100 + 0.587 * 0 + 0.114 * 0);
            expect(img.data[0]).toBe(lum);
            expect(img.data[1]).toBe(lum);
            expect(img.data[2]).toBe(lum);
        });

        it('adds warmth (more red, less blue)', () => {
            const img = createImageData(1, 1, 100, 100, 100);
            applyFilters(img, { ...DEFAULT_FILTERS, warmth: 100 });
            expect(img.data[0]).toBeGreaterThan(100);
            expect(img.data[2]).toBeLessThan(100);
        });

        it('adds contrast pushing darks darker and brights brighter', () => {
            const dark = createImageData(1, 1, 50, 50, 50);
            const bright = createImageData(1, 1, 200, 200, 200);
            applyFilters(dark, { ...DEFAULT_FILTERS, contrast: 200 });
            applyFilters(bright, { ...DEFAULT_FILTERS, contrast: 200 });
            expect(dark.data[0]).toBeLessThan(50);
            expect(bright.data[0]).toBeGreaterThan(200);
        });

        it('handles empty 1x1 image', () => {
            const img = createImageData(1, 1, 0, 0, 0);
            expect(() => applyFilters(img, DEFAULT_FILTERS)).not.toThrow();
        });
    });

    describe('buildCSSFilter', () => {
        it('returns none for default filters', () => {
            expect(buildCSSFilter(DEFAULT_FILTERS)).toBe('none');
        });

        it('returns brightness when changed', () => {
            expect(buildCSSFilter({ ...DEFAULT_FILTERS, brightness: 150 }))
                .toContain('brightness(150%)');
        });

        it('returns combined filters', () => {
            const css = buildCSSFilter({
                ...DEFAULT_FILTERS,
                brightness: 120,
                contrast: 80,
                saturation: 110
            });
            expect(css).toContain('brightness(120%)');
            expect(css).toContain('contrast(80%)');
            expect(css).toContain('saturate(110%)');
        });
    });

    describe('renderFilteredImage', () => {
        it('renders filtered output onto provided canvas', () => {
            const imgData = { width: 2, height: 2, data: new Uint8ClampedArray([100, 150, 200, 255, 100, 150, 200, 255, 100, 150, 200, 255, 100, 150, 200, 255]) };
            const ctx = {
                drawImage: vi.fn(),
                getImageData: vi.fn(() => imgData),
                putImageData: vi.fn(),
                filter: ''
            };
            const canvas = { width: 2, height: 2, toDataURL: vi.fn(() => 'data:image/png;base64,abc') };
            const img = { naturalWidth: 2, naturalHeight: 2, complete: true };

            const result = renderFilteredImage(img, DEFAULT_FILTERS, canvas, ctx);
            expect(result).toBe(canvas);
            expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, 2, 2);
            expect(ctx.putImageData).toHaveBeenCalled();
        });
    });
});
