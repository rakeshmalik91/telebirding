import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import FirebaseApi from '../../scripts/modules/firebase-api.js';

describe('FirebaseApi', () => {
    const originalLocation = global.window.location;

    beforeEach(() => {
        // Clear window mock if needed
        global.window.FIREBASE_ENABLED = undefined;
        // firebase is mocked in setup.js
    });

    afterEach(() => {
        vi.restoreAllMocks();
        global.window.location = originalLocation;
        global.window.FIREBASE_ENABLED = undefined;
    });

    it('should determine if Firebase is enabled based on origin', () => {
        // Localhost public
        global.window.location = { origin: 'http://localhost:5000', pathname: '/' };
        expect(FirebaseApi.FIREBASE_ENABLED).toBe(false);

        // Production
        global.window.location = { origin: 'https://telebirding.com', pathname: '/' };
        expect(FirebaseApi.FIREBASE_ENABLED).toBe(true);

        // Admin override
        global.window.location = { origin: 'http://localhost:5000', pathname: '/admin' };
        expect(FirebaseApi.FIREBASE_ENABLED).toBe(true);
    });

    it('should allow manual override of FIREBASE_ENABLED', () => {
        global.window.FIREBASE_ENABLED = true;
        global.window.location = { origin: 'http://localhost:5000', pathname: '/' };
        expect(FirebaseApi.FIREBASE_ENABLED).toBe(true);
    });

    it('should initialize firebase correctly via getFirebase', async () => {
        // getFirebase() caches its instance in module state, so a fresh
        // module instance is required to observe initializeApp being
        // called regardless of which tests ran (and initialized) before.
        vi.resetModules();
        const { default: FreshFirebaseApi } = await import('../../scripts/modules/firebase-api.js');
        const initSpy = vi.spyOn(firebase, 'initializeApp');
        const fb = FreshFirebaseApi.getFirebase();
        expect(fb).toBe(firebase);
        expect(initSpy).toHaveBeenCalledWith(FreshFirebaseApi.config);
    });

    it('should activate app check when FIREBASE_APPCHECK_ENABLED is true', async () => {
        vi.resetModules();
        const { default: FreshFirebaseApi } = await import('../../scripts/modules/firebase-api.js');

        const origValue = FreshFirebaseApi.FIREBASE_APPCHECK_ENABLED;
        FreshFirebaseApi.FIREBASE_APPCHECK_ENABLED = true;

        // Mock appCheck
        const activateFn = vi.fn();
        firebase.appCheck = vi.fn(() => ({ activate: activateFn }));
        firebase.appCheck.ReCaptchaV3Provider = vi.fn();

        const fb = FreshFirebaseApi.getFirebase();
        expect(fb).toBe(firebase);
        expect(activateFn).toHaveBeenCalled();

        FreshFirebaseApi.FIREBASE_APPCHECK_ENABLED = origValue;
    });

    it('should have moveFile method that chains Firebase operations', async () => {
        const mockBlob = new Blob(['data']);
        const mockUrl = 'https://firebasestorage.googleapis.com/test';

        const deleteFn = vi.fn(() => Promise.resolve());
        const putFn = vi.fn(() => Promise.resolve());
        const getDownloadURLFn = vi.fn(() => Promise.resolve(mockUrl));

        firebase.storage = vi.fn(() => ({
            ref: vi.fn(() => ({
                getDownloadURL: getDownloadURLFn,
                put: putFn,
                delete: deleteFn
            }))
        }));

        // Mock fetch
        const origFetch = global.fetch;
        global.fetch = vi.fn(() => Promise.resolve({ blob: () => Promise.resolve(mockBlob) }));

        await FirebaseApi.moveFile('old/path.jpg', 'new/path.jpg');

        expect(global.fetch).toHaveBeenCalledWith(mockUrl);
        expect(putFn).toHaveBeenCalledWith(mockBlob);
        expect(deleteFn).toHaveBeenCalled();

        global.fetch = origFetch;
    });
});
