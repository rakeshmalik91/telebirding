/**
 * Converts a Sony Alpha .ARW (TIFF-based RAW) File into a .jpg File by
 * extracting the largest embedded JPEG preview from its TIFF IFDs or JPEG stream.
 */

function readFileBuffer(file) {
    if (file && typeof file.arrayBuffer === 'function') {
        return file.arrayBuffer();
    }
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error || new Error('Failed to read ARW file'));
        reader.readAsArrayBuffer(file);
    });
}

function readTiffAscii(bytes, view, entryPos, count, valOffset) {
    if (!count || count <= 0) return null;
    const start = count <= 4 ? entryPos + 8 : valOffset;
    if (start + count > bytes.length) return null;
    let str = '';
    for (let i = 0; i < count; i++) {
        const ch = bytes[start + i];
        if (ch === 0) break;
        str += String.fromCharCode(ch);
    }
    return str.trim() || null;
}

function parseTiffData(view, bytes) {
    const candidates = [];
    const exifTags = {};
    if (bytes.length < 8) return { candidates, exifTags };

    const byteOrder = view.getUint16(0, false);
    const littleEndian = byteOrder === 0x4949;
    if (!littleEndian && byteOrder !== 0x4D4D) return { candidates, exifTags };
    if (view.getUint16(2, littleEndian) !== 42) return { candidates, exifTags };

    const firstIfdOffset = view.getUint32(4, littleEndian);
    const visited = new Set();
    const queue = [firstIfdOffset];

    while (queue.length > 0) {
        const ifdOffset = queue.shift();
        if (!ifdOffset || visited.has(ifdOffset) || ifdOffset + 2 > bytes.length) continue;
        visited.add(ifdOffset);

        const entryCount = view.getUint16(ifdOffset, littleEndian);
        const entriesEnd = ifdOffset + 2 + entryCount * 12;
        if (entriesEnd > bytes.length) continue;

        let jpegOffset = null;
        let jpegLength = null;

        for (let i = 0; i < entryCount; i++) {
            const entryPos = ifdOffset + 2 + i * 12;
            const tag = view.getUint16(entryPos, littleEndian);
            const type = view.getUint16(entryPos + 2, littleEndian);
            const count = view.getUint32(entryPos + 4, littleEndian);
            const valOffset = view.getUint32(entryPos + 8, littleEndian);

            if (tag === 0x0201) {
                jpegOffset = valOffset;
            } else if (tag === 0x0202) {
                jpegLength = valOffset;
            } else if (tag === 0x8769 && (type === 4 || type === 13)) {
                // ExifIFD pointer
                if (valOffset) queue.push(valOffset);
            } else if (tag === 0x9003 && type === 2 && !exifTags.DateTimeOriginal) {
                exifTags.DateTimeOriginal = readTiffAscii(bytes, view, entryPos, count, valOffset);
            } else if (tag === 0x9004 && type === 2 && !exifTags.DateTimeDigitized) {
                exifTags.DateTimeDigitized = readTiffAscii(bytes, view, entryPos, count, valOffset);
            } else if (tag === 0x0132 && type === 2 && !exifTags.DateTime) {
                exifTags.DateTime = readTiffAscii(bytes, view, entryPos, count, valOffset);
            } else if (tag === 0x014A && (type === 4 || type === 13)) {
                // SubIFDs
                if (count === 1) {
                    queue.push(valOffset);
                } else if (valOffset + count * 4 <= bytes.length) {
                    for (let j = 0; j < count; j++) {
                        queue.push(view.getUint32(valOffset + j * 4, littleEndian));
                    }
                }
            }
        }

        if (
            jpegOffset !== null &&
            jpegLength !== null &&
            jpegLength > 0 &&
            jpegOffset + jpegLength <= bytes.length &&
            bytes[jpegOffset] === 0xFF &&
            bytes[jpegOffset + 1] === 0xD8 &&
            bytes[jpegOffset + 2] === 0xFF
        ) {
            candidates.push({ offset: jpegOffset, length: jpegLength });
        }

        if (entriesEnd + 4 <= bytes.length) {
            const nextIfd = view.getUint32(entriesEnd, littleEndian);
            if (nextIfd) queue.push(nextIfd);
        }
    }

    return { candidates, exifTags };
}

function findJpegEnd(bytes, start) {
    let pos = start + 2;
    while (pos + 1 < bytes.length) {
        if (bytes[pos] !== 0xFF) {
            pos++;
            continue;
        }
        while (pos < bytes.length && bytes[pos] === 0xFF) pos++;
        if (pos >= bytes.length) break;
        const marker = bytes[pos++];
        if (marker === 0x00 || (marker >= 0xD0 && marker <= 0xD7)) continue;
        if (marker === 0xD9) return pos; // EOI
        if (marker === 0xDA) {
            // Start of Scan: scan entropy-coded data until unstuffed FF D9
            while (pos + 1 < bytes.length) {
                if (bytes[pos] === 0xFF) {
                    const next = bytes[pos + 1];
                    if (next === 0xD9) return pos + 2;
                    if (next === 0x00 || (next >= 0xD0 && next <= 0xD7)) {
                        pos += 2;
                        continue;
                    }
                }
                pos++;
            }
            return -1;
        }
        if (pos + 1 >= bytes.length) break;
        const segLen = (bytes[pos] << 8) | bytes[pos + 1];
        if (segLen < 2) break;
        pos += segLen;
    }
    return -1;
}

// Yield to the browser periodically while scanning large RAW files so the
// "Converting ARW to JPG..." loader overlay can paint and keep animating
// instead of the tab appearing frozen for the whole scan.
const SCAN_YIELD_BYTES = 4 * 1024 * 1024;

function yieldToBrowser() {
    return new Promise((resolve) => {
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => resolve());
        } else {
            setTimeout(resolve, 0);
        }
    });
}

async function scanLargestJpeg(bytes) {
    let best = null;
    let lastYieldAt = 0;
    for (let i = 0; i + 4 < bytes.length; i++) {
        if (i - lastYieldAt >= SCAN_YIELD_BYTES) {
            lastYieldAt = i;
            await yieldToBrowser();
        }
        if (bytes[i] === 0xFF && bytes[i + 1] === 0xD8 && bytes[i + 2] === 0xFF) {
            const marker = bytes[i + 3];
            if ((marker >= 0xE0 && marker <= 0xEF) || marker === 0xDB || marker === 0xC0 || marker === 0xC4) {
                const end = findJpegEnd(bytes, i);
                if (end > i) {
                    const length = end - i;
                    if (!best || length > best.length) {
                        best = { offset: i, length };
                    }
                    i = end - 1;
                }
            }
        }
    }
    return best;
}

export function isArwFile(file) {
    if (!file) return false;
    return /\.arw$/i.test(file.name || '') || /sony-arw|x-sony-arw/i.test(file.type || '');
}

export async function convertArwToJpg(file) {
    const buffer = await readFileBuffer(file);
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);

    const { candidates: tiffCandidates, exifTags } = parseTiffData(view, bytes);
    let best = tiffCandidates.reduce((max, c) => (!max || c.length > max.length ? c : max), null);

    // If TIFF IFDs only exposed a tiny thumbnail (< 50KB), scan for a larger embedded preview
    if (!best || best.length < 50 * 1024) {
        const scanned = await scanLargestJpeg(bytes);
        if (scanned && (!best || scanned.length > best.length)) {
            best = scanned;
        }
    }

    if (!best) {
        throw new Error(`Could not extract JPEG preview from ${file?.name || 'ARW file'}`);
    }

    const jpegBytes = bytes.slice(best.offset, best.offset + best.length);
    const jpgName = (file?.name || 'photo.arw').replace(/\.arw$/i, '.jpg');
    const jpgFile = new File([jpegBytes], jpgName, {
        type: 'image/jpeg',
        lastModified: file?.lastModified || Date.now()
    });
    if (exifTags.DateTimeOriginal || exifTags.DateTimeDigitized || exifTags.DateTime) {
        jpgFile.exifTags = exifTags;
    }
    return jpgFile;
}
