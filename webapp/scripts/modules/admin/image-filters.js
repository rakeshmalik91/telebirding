// Image filter processing for the admin media preview popup.
// Applies brightness, exposure, contrast, shadows, highlights, warmth,
// tint, dehaze, sharpness, saturation, and vibrance via canvas pixel manipulation.

const clamp = (v, min = 0, max = 255) => Math.max(min, Math.min(max, v));
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function luminance(r, g, b) {
	return 0.299 * r + 0.587 * g + 0.114 * b;
}

// Default filter values (percentages where applicable, 0 = neutral)
export const DEFAULT_FILTERS = {
	brightness: 100,
	exposure: 0,
	contrast: 100,
	shadows: 0,
	highlights: 0,
	warmth: 0,
	tint: 0,
	dehaze: 0,
	sharpness: 0,
	saturation: 100,
	vibrance: 0
};

// Slider definitions: { key, label, min, max, step, default }
export const FILTER_SLIDERS = [
	{ key: 'brightness', label: 'Brightness', min: 0, max: 200, step: 1, default: 100 },
	{ key: 'exposure', label: 'Exposure', min: -100, max: 100, step: 1, default: 0 },
	{ key: 'contrast', label: 'Contrast', min: 0, max: 200, step: 1, default: 100 },
	{ key: 'shadows', label: 'Shadows', min: -100, max: 100, step: 1, default: 0 },
	{ key: 'highlights', label: 'Highlights', min: -100, max: 100, step: 1, default: 0 },
	{ key: 'warmth', label: 'Warmth', min: -100, max: 100, step: 1, default: 0 },
	{ key: 'tint', label: 'Tint', min: -100, max: 100, step: 1, default: 0 },
	{ key: 'dehaze', label: 'Dehaze', min: -100, max: 100, step: 1, default: 0 },
	{ key: 'sharpness', label: 'Sharpness', min: 0, max: 200, step: 1, default: 0 },
	{ key: 'saturation', label: 'Saturation', min: 0, max: 200, step: 1, default: 100 },
	{ key: 'vibrance', label: 'Vibrance', min: -100, max: 100, step: 1, default: 0 }
];

// Apply all filters to an ImageData object in place.
export function applyFilters(imageData, filters) {
	const d = imageData.data;
	const len = d.length;
	const width = imageData.width;
	const height = imageData.height;

	const {
		brightness = 100, exposure = 0, contrast = 100, shadows = 0, highlights = 0,
		warmth = 0, tint = 0, dehaze = 0, sharpness = 0, saturation = 100, vibrance = 0
	} = filters;

	const bright = brightness / 100;
	// Exposure in stops; translate to a linear multiplier.
	const exposureFactor = Math.pow(2, (exposure / 100) * 2);
	const contrastFactor = contrast / 100;
	const contrastMid = 128;
	const sat = saturation / 100;
	const shadowsAmt = shadows / 100;
	const highlightsAmt = highlights / 100;
	const warmthAmt = warmth / 100;
	const tintAmt = tint / 100;
	const dehazeAmt = dehaze / 100;
	const vibranceAmt = vibrance / 100;

	// Snapshot original pixel values for shadows/highlights/dehaze/sharpness reference.
	const original = new Uint8ClampedArray(d);

	// Pass 1: per-pixel adjustments (brightness, exposure, contrast, saturation,
	// warmth, tint, shadows, highlights, vibrance, dehaze).
	for (let i = 0; i < len; i += 4) {
		let r = original[i];
		let g = original[i + 1];
		let b = original[i + 2];
		const lum = luminance(r, g, b);

		// Brightness & Exposure
		r *= bright * exposureFactor;
		g *= bright * exposureFactor;
		b *= bright * exposureFactor;

		// Contrast (pivot around mid-gray)
		r = contrastMid + (r - contrastMid) * contrastFactor;
		g = contrastMid + (g - contrastMid) * contrastFactor;
		b = contrastMid + (b - contrastMid) * contrastFactor;

		// Saturation (toward grayscale luminance)
		const gray = lum;
		r = gray + (r - gray) * sat;
		g = gray + (g - gray) * sat;
		b = gray + (b - gray) * sat;

		// Warmth: positive = warmer (more red/yellow, less blue)
		r += warmthAmt * 30;
		b -= warmthAmt * 30;

		// Tint: positive = more magenta (red + blue), less green
		r += tintAmt * 20;
		b += tintAmt * 20;
		g -= tintAmt * 20;

		// Shadows: lift (positive) or deepen (negative) dark tones
		if (lum < 128) {
			const factor = 1 - lum / 128;
			const lift = shadowsAmt * 60 * factor;
			r += lift;
			g += lift;
			b += lift;
		}

		// Highlights: positive brightens bright tones, negative recovers them darker
		if (lum > 128) {
			const factor = (lum - 128) / 128;
			const adj = highlightsAmt * 60 * factor;
			r += adj;
			g += adj;
			b += adj;
		}

		// Vibrance: smart saturation - affects muted colors more than saturated ones.
		if (vibranceAmt !== 0) {
			const mx = Math.max(r, g, b);
			const mn = Math.min(r, g, b);
			const satDiff = mx - mn;
			const vibFactor = vibranceAmt * 25 * (1 - satDiff / 255);
			r += vibFactor;
			g += vibFactor;
			b += vibFactor;
		}

		// Dehaze: push darks darker and brights brighter in midtones.
		if (dehazeAmt !== 0) {
			const dh = dehazeAmt * 40;
			if (lum < 128) {
				const f = 1 - lum / 128;
				r -= dh * f;
				g -= dh * f;
				b -= dh * f;
			} else {
				const f = (lum - 128) / 128;
				r += dh * f;
				g += dh * f;
				b += dh * f;
			}
		}

		d[i] = clamp(r);
		d[i + 1] = clamp(g);
		d[i + 2] = clamp(b);
	}

	// Pass 2: Sharpness via convolution (unsharp-mask style).
	if (sharpness !== 0 && width > 2 && height > 2) {
		const amount = sharpness / 100;
		const kernel = [0, -1, 0, -1, 5, -1, 0, -1, 0];
		const sharpened = new Uint8ClampedArray(d);

		for (let y = 1; y < height - 1; y++) {
			for (let x = 1; x < width - 1; x++) {
				for (let c = 0; c < 3; c++) {
					let val = 0;
					for (let ky = -1; ky <= 1; ky++) {
						for (let kx = -1; kx <= 1; kx++) {
							const idx = ((y + ky) * width + (x + kx)) * 4 + c;
							val += d[idx] * kernel[(ky + 1) * 3 + (kx + 1)];
						}
					}
					const sIdx = (y * width + x) * 4 + c;
					sharpened[sIdx] = clamp(d[sIdx] + (val - d[sIdx]) * amount);
				}
			}
		}
		// Copy border pixels untouched, interior from sharpened.
		for (let i = 0; i < len; i++) d[i] = sharpened[i];
	}

	return imageData;
}

// Render a filtered version of an image element onto a canvas and return the canvas.
// Captures source pixels from the already-displayed DOM image (no cross-origin Image loading).
export function renderFilteredImage(img, filters, canvas = null, ctx = null) {
	const useOwnCanvas = !canvas;
	if (useOwnCanvas) {
		canvas = document.createElement('canvas');
		ctx = canvas.getContext('2d', { willReadFrequently: true });
	}
	canvas.width = img.naturalWidth || img.width;
	canvas.height = img.naturalHeight || img.height;

	ctx.filter = 'none';
	ctx.drawImage(img, 0, 0);
	const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
	applyFilters(imageData, filters);
	ctx.putImageData(imageData, 0, 0);

	return canvas;
}

// Render filtered output onto canvas from previously captured source ImageData.
// Avoids re-drawing remote images (which can taint the canvas cross-origin).
export function renderFilteredData(originalData, width, height, filters, canvas, ctx) {
	if (!canvas) {
		canvas = document.createElement('canvas');
		ctx = canvas.getContext('2d', { willReadFrequently: true });
	}
	canvas.width = width;
	canvas.height = height;

	// Restore pristine source pixels (copy so we never mutate originalData).
	const imageData = ctx.createImageData(width, height);
	imageData.data.set(originalData);
	applyFilters(imageData, filters);
	ctx.putImageData(imageData, 0, 0);

	return canvas;
}

// Convert filter values to a CSS filter string for lightweight preview (brightness,
// contrast, saturation only). Used for instant hover/thumb preview if desired.
export function buildCSSFilter(filters) {
	const parts = [];
	if (filters.brightness !== 100) parts.push(`brightness(${filters.brightness}%)`);
	if (filters.contrast !== 100) parts.push(`contrast(${filters.contrast}%)`);
	if (filters.saturation !== 100) parts.push(`saturate(${filters.saturation}%)`);
	return parts.length ? parts.join(' ') : 'none';
}
