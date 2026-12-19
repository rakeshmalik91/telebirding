import { describe, it, expect } from 'vitest';
import { isArwFile, convertArwToJpg } from '../../scripts/modules/arw-converter.js';

function buildSyntheticArwWithJpeg(jpegBytes) {
    // Minimal little-endian TIFF header + IFD0 with JPEGInterchangeFormat (0x0201) & Length (0x0202)
    // Header: 8 bytes; IFD0 at offset 8: 2-byte count (2) + 2*12-byte entries + 4-byte nextIFD = 30 bytes -> JPEG at 38
    const jpegOffset = 38;
    const totalLen = jpegOffset + jpegBytes.length;
    const buf = new ArrayBuffer(totalLen);
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);

    view.setUint16(0, 0x4949, false); // 'II' little-endian
    view.setUint16(2, 42, true);
    view.setUint32(4, 8, true); // IFD0 offset

    view.setUint16(8, 2, true); // 2 entries
    // Entry 0: tag 0x0201 (JPEGInterchangeFormat), type LONG (4), count 1, value = jpegOffset
    view.setUint16(10, 0x0201, true);
    view.setUint16(12, 4, true);
    view.setUint32(14, 1, true);
    view.setUint32(18, jpegOffset, true);

    // Entry 1: tag 0x0202 (JPEGInterchangeFormatLength), type LONG (4), count 1, value = jpegBytes.length
    view.setUint16(22, 0x0202, true);
    view.setUint16(24, 4, true);
    view.setUint32(26, 1, true);
    view.setUint32(30, jpegBytes.length, true);

    view.setUint32(34, 0, true); // next IFD = 0
    bytes.set(jpegBytes, jpegOffset);

    return new File([buf], 'DSC01234.ARW', { type: '' });
}

describe('ARW Converter Module', () => {
    it('detects .ARW files by extension or MIME type', () => {
        expect(isArwFile(new File([''], 'photo.ARW'))).toBe(true);
        expect(isArwFile(new File([''], 'photo.arw'))).toBe(true);
        expect(isArwFile(new File([''], 'raw', { type: 'image/x-sony-arw' }))).toBe(true);
        expect(isArwFile(new File([''], 'photo.jpg', { type: 'image/jpeg' }))).toBe(false);
    });

    it('extracts embedded JPEG from TIFF-based ARW and returns a .jpg File', async () => {
        const fakeJpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x11, 0x22, 0xFF, 0xD9]);
        const arwFile = buildSyntheticArwWithJpeg(fakeJpeg);

        const jpgFile = await convertArwToJpg(arwFile);
        expect(jpgFile.name).toBe('DSC01234.jpg');
        expect(jpgFile.type).toBe('image/jpeg');
        expect(jpgFile.size).toBe(fakeJpeg.length);
        const outBuf = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsArrayBuffer(jpgFile);
        });
        expect(Array.from(new Uint8Array(outBuf))).toEqual(Array.from(fakeJpeg));
    });

    it('finds the embedded JPEG in a large RAW file (async scan yields to the browser)', async () => {
        // No TIFF JPEG tags, so conversion falls back to scanning the raw
        // bytes for the largest embedded JPEG. Padding past the 4MB yield
        // threshold ensures the scan yields periodically (keeping the
        // "Converting..." overlay responsive) instead of blocking.
        const fakeJpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x11, 0x22, 0xFF, 0xD9]);
        const padding = new Uint8Array(5 * 1024 * 1024);
        const buf = new ArrayBuffer(padding.length + fakeJpeg.length);
        const bytes = new Uint8Array(buf);
        bytes.set(padding);
        bytes.set(fakeJpeg, padding.length);

        const arwFile = new File([buf], 'big.ARW', { type: '' });
        const jpgFile = await convertArwToJpg(arwFile);
        expect(jpgFile.name).toBe('big.jpg');
        expect(jpgFile.size).toBe(fakeJpeg.length);
    });

    it('throws a clear error when ARW contains no embedded JPEG', async () => {
        const invalidArw = new File([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])], 'bad.ARW');
        await expect(convertArwToJpg(invalidArw)).rejects.toThrow('Could not extract JPEG preview from bad.ARW');
    });

    it('extracts DateTimeOriginal from ExifIFD in ARW and attaches exifTags to converted File', async () => {
        const fakeJpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x11, 0x22, 0xFF, 0xD9]);
        const dateStr = '2026:11:21 07:15:30\0'; // 20 bytes
        // IFD0 at 8: 3 entries (0x0201, 0x0202, 0x8769) -> 8 + 2 + 36 + 4 = 50
        // ExifIFD at 50: 1 entry (0x9003) -> 50 + 2 + 12 + 4 = 68
        // dateStr at 68 (20 bytes) -> 88
        // jpeg at 88
        const exifOffset = 50;
        const dateOffset = 68;
        const jpegOffset = 88;
        const buf = new ArrayBuffer(jpegOffset + fakeJpeg.length);
        const view = new DataView(buf);
        const bytes = new Uint8Array(buf);

        view.setUint16(0, 0x4949, false);
        view.setUint16(2, 42, true);
        view.setUint32(4, 8, true);

        view.setUint16(8, 3, true);
        view.setUint16(10, 0x0201, true); view.setUint16(12, 4, true); view.setUint32(14, 1, true); view.setUint32(18, jpegOffset, true);
        view.setUint16(22, 0x0202, true); view.setUint16(24, 4, true); view.setUint32(26, 1, true); view.setUint32(30, fakeJpeg.length, true);
        view.setUint16(34, 0x8769, true); view.setUint16(36, 4, true); view.setUint32(38, 1, true); view.setUint32(42, exifOffset, true);
        view.setUint32(46, 0, true);

        view.setUint16(50, 1, true);
        view.setUint16(52, 0x9003, true); view.setUint16(54, 2, true); view.setUint32(56, dateStr.length, true); view.setUint32(60, dateOffset, true);
        view.setUint32(64, 0, true);

        for (let i = 0; i < dateStr.length; i++) bytes[dateOffset + i] = dateStr.charCodeAt(i);
        bytes.set(fakeJpeg, jpegOffset);

        const arwFile = new File([buf], 'DSC09999.ARW', { type: '' });
        const jpgFile = await convertArwToJpg(arwFile);
        expect(jpgFile.exifTags?.DateTimeOriginal).toBe('2026:11:21 07:15:30');
    });
});
