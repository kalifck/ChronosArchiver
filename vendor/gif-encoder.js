/**
 * vendor/gif-encoder.js
 * Lightweight, 100% offline, CSP-safe GIF89a animated loop encoder for ChronosArchiver.
 * Features Median-Cut 256-color adaptive palette quantization, 15-bit O(1) RGB lookup cache,
 * subtle 4x4 Bayer ordered dithering (eliminates dark gradient banding), NETSCAPE2.0 infinite loop,
 * and standard variable-width LZW byte-stream compression. Zero external dependencies, zero eval().
 */
(function (root) {
    'use strict';

    // 4x4 Bayer matrix normalized around [-6..+6] for smooth dark-mode glass gradients
    const BAYER_4X4 = [
        -6,  2, -4,  4,
         6, -2,  8,  0,
        -3,  5, -5,  3,
         9,  1,  7, -1
    ];

    class ByteStream {
        constructor(initialCapacity = 524288) {
            this.buf = new Uint8Array(initialCapacity);
            this.len = 0;
        }

        ensure(extra) {
            if (this.len + extra <= this.buf.length) return;
            let nextCap = this.buf.length * 2;
            while (nextCap < this.len + extra) nextCap *= 2;
            const next = new Uint8Array(nextCap);
            next.set(this.buf.subarray(0, this.len));
            this.buf = next;
        }

        writeByte(b) {
            if (this.len >= this.buf.length) this.ensure(1);
            this.buf[this.len++] = b & 0xFF;
        }

        writeBytes(arr, count = arr.length) {
            this.ensure(count);
            this.buf.set(arr.subarray ? arr.subarray(0, count) : arr, this.len);
            this.len += count;
        }

        writeUint16LE(val) {
            this.ensure(2);
            this.buf[this.len++] = val & 0xFF;
            this.buf[this.len++] = (val >> 8) & 0xFF;
        }

        writeAscii(str) {
            this.ensure(str.length);
            for (let i = 0; i < str.length; i++) {
                this.buf[this.len++] = str.charCodeAt(i) & 0x7F;
            }
        }

        toUint8Array() {
            return this.buf.slice(0, this.len);
        }
    }

    /**
     * Builds a 256-color RGB palette (768 bytes) using Median-Cut over a 15-bit RGB histogram,
     * plus a 32,768-entry lookup table mapping 5-5-5 RGB -> nearest palette index.
     */
    function buildAdaptivePaletteAndLUT(rgbaSample) {
        const hist = new Uint32Array(32768);
        const totalPixels = rgbaSample.length >>> 2;
        const stride = totalPixels > 180000 ? 2 : 1;

        for (let p = 0; p < totalPixels; p += stride) {
            const idx = p << 2;
            const r5 = rgbaSample[idx] >>> 3;
            const g5 = rgbaSample[idx + 1] >>> 3;
            const b5 = rgbaSample[idx + 2] >>> 3;
            hist[(r5 << 10) | (g5 << 5) | b5]++;
        }

        const colors = [];
        for (let code = 0; code < 32768; code++) {
            const count = hist[code];
            if (count > 0) {
                colors.push({
                    r: ((code >>> 10) & 31) * 8 + 4,
                    g: ((code >>> 5) & 31) * 8 + 4,
                    b: (code & 31) * 8 + 4,
                    count
                });
            }
        }

        const palette = new Uint8Array(256 * 3);
        if (colors.length === 0) {
            return { palette, lut: new Uint8Array(32768) };
        }

        const makeBox = (items) => {
            let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0, pop = 0;
            for (let i = 0; i < items.length; i++) {
                const c = items[i];
                if (c.r < rMin) rMin = c.r;
                if (c.r > rMax) rMax = c.r;
                if (c.g < gMin) gMin = c.g;
                if (c.g > gMax) gMax = c.g;
                if (c.b < bMin) bMin = c.b;
                if (c.b > bMax) bMax = c.b;
                pop += c.count;
            }
            const rSpan = (rMax - rMin) * 1.1;
            const gSpan = (gMax - gMin) * 1.3;
            const bSpan = (bMax - bMin) * 1.0;
            const maxSpan = Math.max(rSpan, gSpan, bSpan);
            return {
                items,
                rSpan,
                gSpan,
                bSpan,
                score: maxSpan * Math.pow(pop, 0.35),
                splittable: items.length > 1 && maxSpan > 0
            };
        };

        const PINNED_BRAND_RGB = [
            [5, 8, 18],       // Deep Obsidian
            [15, 23, 42],     // Slate Glass
            [248, 250, 252],  // Crisp White Text
            [16, 185, 129],   // Tech & Learning Emerald
            [245, 158, 11],   // News & World Amber
            [56, 189, 248],   // Search Sky Cyan
            [129, 140, 248],  // Entertainment Indigo
            [244, 114, 182],  // Social & Forums Rose
            [167, 139, 250]   // Life & Shop Violet
        ];
        const maxMedianBoxes = 256 - PINNED_BRAND_RGB.length;

        const boxes = [makeBox(colors)];
        while (boxes.length < maxMedianBoxes) {
            let bestIdx = -1;
            let bestScore = -1;
            for (let i = 0; i < boxes.length; i++) {
                if (boxes[i].splittable && boxes[i].score > bestScore) {
                    bestScore = boxes[i].score;
                    bestIdx = i;
                }
            }
            if (bestIdx === -1) break;

            const box = boxes[bestIdx];
            const channel = (box.gSpan >= box.rSpan && box.gSpan >= box.bSpan)
                ? 'g'
                : (box.rSpan >= box.bSpan ? 'r' : 'b');

            box.items.sort((a, b) => a[channel] - b[channel]);

            // Split near weighted median (clamped so both halves stay non-empty)
            let totalWeight = 0;
            for (let i = 0; i < box.items.length; i++) totalWeight += box.items[i].count;
            let acc = 0;
            let splitAt = box.items.length >>> 1;
            for (let i = 0; i < box.items.length - 1; i++) {
                acc += box.items[i].count;
                if (acc >= totalWeight * 0.5) {
                    splitAt = i + 1;
                    break;
                }
            }
            if (splitAt <= 0) splitAt = 1;
            if (splitAt >= box.items.length) splitAt = box.items.length - 1;

            const left = makeBox(box.items.slice(0, splitAt));
            const right = makeBox(box.items.slice(splitAt));
            boxes.splice(bestIdx, 1, left, right);
        }

        const numMedian = Math.min(maxMedianBoxes, boxes.length);
        for (let i = 0; i < numMedian; i++) {
            const items = boxes[i].items;
            let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
            for (let j = 0; j < items.length; j++) {
                const c = items[j];
                rSum += c.r * c.count;
                gSum += c.g * c.count;
                bSum += c.b * c.count;
                wSum += c.count;
            }
            const inv = wSum > 0 ? (1 / wSum) : 0;
            palette[i * 3]     = Math.round(rSum * inv);
            palette[i * 3 + 1] = Math.round(gSum * inv);
            palette[i * 3 + 2] = Math.round(bSum * inv);
        }

        let numPalette = numMedian;
        for (let k = 0; k < PINNED_BRAND_RGB.length && numPalette < 256; k++) {
            const [pr, pg, pb] = PINNED_BRAND_RGB[k];
            palette[numPalette * 3]     = pr;
            palette[numPalette * 3 + 1] = pg;
            palette[numPalette * 3 + 2] = pb;
            numPalette++;
        }

        // Precompute 15-bit RGB -> nearest palette entry using perceptual distance
        const lut = new Uint8Array(32768);
        for (let r5 = 0; r5 < 32; r5++) {
            const r = (r5 << 3) | (r5 >>> 2);
            for (let g5 = 0; g5 < 32; g5++) {
                const g = (g5 << 3) | (g5 >>> 2);
                for (let b5 = 0; b5 < 32; b5++) {
                    const b = (b5 << 3) | (b5 >>> 2);
                    let bestP = 0;
                    let bestDist = 1e12;
                    for (let p = 0; p < numPalette; p++) {
                        const pOff = p * 3;
                        const dr = r - palette[pOff];
                        const dg = g - palette[pOff + 1];
                        const db = b - palette[pOff + 2];
                        const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
                        if (dist < bestDist) {
                            bestDist = dist;
                            bestP = p;
                            if (dist === 0) break;
                        }
                    }
                    lut[(r5 << 10) | (g5 << 5) | b5] = bestP;
                }
            }
        }

        return { palette, lut };
    }

    /**
     * Maps RGBA pixels to 8-bit palette indices with subtle 4x4 ordered Bayer dithering.
     */
    function mapFrameToIndexed(rgba, width, height, lut, indexedOut) {
        let p = 0;
        for (let y = 0; y < height; y++) {
            const bayerRow = (y & 3) << 2;
            for (let x = 0; x < width; x++) {
                const dither = BAYER_4X4[bayerRow | (x & 3)] >> 1; // [-3..+4]
                const off = p << 2;
                let r = rgba[off] + dither;
                let g = rgba[off + 1] + dither;
                let b = rgba[off + 2] + dither;
                if (r < 0) r = 0; else if (r > 255) r = 255;
                if (g < 0) g = 0; else if (g > 255) g = 255;
                if (b < 0) b = 0; else if (b > 255) b = 255;

                indexedOut[p] = lut[((r >>> 3) << 10) | ((g >>> 3) << 5) | (b >>> 3)];
                p++;
            }
        }
    }

    /**
     * Encodes an 8-bit indexed image into GIF89a LZW sub-blocks using a flat hash/trie table.
     */
    function writeLZWIndexedPixels(stream, indexedPixels) {
        const minCodeSize = 8;
        const clearCode = 1 << minCodeSize; // 256
        const eoiCode = clearCode + 1;      // 257

        stream.writeByte(minCodeSize);

        // Flat transition table: 4096 prefixes * 256 suffixes = 1,048,576 Int16 entries (-1 = empty)
        const nextTable = new Int16Array(4096 * 256);
        nextTable.fill(-1);

        let codeSize = minCodeSize + 1; // 9 bits initially
        let nextCode = eoiCode + 1;     // 258
        let maxCodeForBits = (1 << codeSize) - 1; // 511

        const subBlock = new Uint8Array(255);
        let subLen = 0;
        let bitBuf = 0;
        let bitCount = 0;

        const flushSubBlock = () => {
            if (subLen > 0) {
                stream.writeByte(subLen);
                stream.writeBytes(subBlock, subLen);
                subLen = 0;
            }
        };

        const emitCode = (code) => {
            bitBuf |= (code << bitCount);
            bitCount += codeSize;
            while (bitCount >= 8) {
                subBlock[subLen++] = bitBuf & 0xFF;
                if (subLen === 255) flushSubBlock();
                bitBuf >>>= 8;
                bitCount -= 8;
            }
        };

        // Emit initial Clear Code
        emitCode(clearCode);

        if (indexedPixels.length === 0) {
            emitCode(eoiCode);
            if (bitCount > 0) {
                subBlock[subLen++] = bitBuf & 0xFF;
            }
            flushSubBlock();
            stream.writeByte(0);
            return;
        }

        let prefix = indexedPixels[0];
        for (let i = 1; i < indexedPixels.length; i++) {
            const k = indexedPixels[i];
            const key = (prefix << 8) | k;
            const hit = nextTable[key];

            if (hit !== -1) {
                prefix = hit;
            } else {
                emitCode(prefix);
                if (nextCode < 4096) {
                    nextTable[key] = nextCode;
                    if (nextCode > maxCodeForBits && codeSize < 12) {
                        codeSize++;
                        maxCodeForBits = (1 << codeSize) - 1;
                    }
                    nextCode++;
                } else {
                    // Dictionary full: emit Clear Code and reset LZW table
                    emitCode(clearCode);
                    nextTable.fill(-1);
                    codeSize = minCodeSize + 1;
                    maxCodeForBits = (1 << codeSize) - 1;
                    nextCode = eoiCode + 1;
                }
                prefix = k;
            }
        }

        emitCode(prefix);
        emitCode(eoiCode);

        if (bitCount > 0) {
            subBlock[subLen++] = bitBuf & 0xFF;
        }
        flushSubBlock();
        stream.writeByte(0x00); // Block terminator
    }

    class ChronosGifEncoder {
        /**
         * @param {number} width
         * @param {number} height
         * @param {{ delayCs?: number }} options delayCs = frame delay in 1/100s (e.g. 8 = 80ms = 12.5fps)
         */
        constructor(width, height, options = {}) {
            this.width = width | 0;
            this.height = height | 0;
            const computedDelayCs = options.delayCs || (options.delayMs ? Math.round(options.delayMs / 10) : 6);
            this.delayCs = Math.max(2, computedDelayCs);
            this.stream = new ByteStream(1024 * 1024);
            this.palette = null;
            this.lut = null;
            this.indexedScratch = new Uint8Array(this.width * this.height);
            this.started = false;
            this.finished = false;
            this._cachedBytes = null;
        }

        _initWithSample(rgbaData) {
            const { palette, lut } = buildAdaptivePaletteAndLUT(rgbaData);
            this.palette = palette;
            this.lut = lut;

            const s = this.stream;
            // 1. GIF89a Header
            s.writeAscii('GIF89a');

            // 2. Logical Screen Descriptor (Global Color Table = 256 colors -> 0xF7)
            s.writeUint16LE(this.width);
            s.writeUint16LE(this.height);
            s.writeByte(0xF7); // GCT=1, ColorRes=7 (8-bit), Sort=0, Size=7 (2^(7+1)=256)
            s.writeByte(0x00); // Background color index
            s.writeByte(0x00); // Default pixel aspect ratio

            // 3. Global Color Table (768 bytes)
            s.writeBytes(this.palette, 768);

            // 4. NETSCAPE2.0 Application Extension for Infinite Seamless Looping
            s.writeByte(0x21); // Extension Introducer
            s.writeByte(0xFF); // Application Extension Label
            s.writeByte(0x0B); // Block Size (11 bytes)
            s.writeAscii('NETSCAPE2.0');
            s.writeByte(0x03); // Sub-block length
            s.writeByte(0x01); // Loop sub-block ID
            s.writeUint16LE(0); // 0 = loop forever
            s.writeByte(0x00); // Block terminator

            this.started = true;
        }

        /**
         * Adds an RGBA Uint8ClampedArray / Uint8Array frame to the GIF stream.
         * @param {Uint8ClampedArray|Uint8Array} rgbaData
         * @param {Uint8ClampedArray|Uint8Array} [paletteSample] optional multi-color sample for frame 0
         */
        addFrameRGBA(rgbaData, paletteSample = null) {
            if (!this.started) {
                this._initWithSample(paletteSample || rgbaData);
            }

            const s = this.stream;

            // Graphic Control Extension
            s.writeByte(0x21); // Extension Introducer
            s.writeByte(0xF9); // Graphic Control Label
            s.writeByte(0x04); // Byte size
            s.writeByte(0x04); // Disposal = 1 (Do not dispose / overwrite full frame), no transparency
            s.writeUint16LE(this.delayCs);
            s.writeByte(0x00); // Transparent color index (unused)
            s.writeByte(0x00); // Block terminator

            // Image Descriptor
            s.writeByte(0x2C); // Image Separator
            s.writeUint16LE(0); // Left
            s.writeUint16LE(0); // Top
            s.writeUint16LE(this.width);
            s.writeUint16LE(this.height);
            s.writeByte(0x00); // Use Global Color Table, non-interlaced

            // Quantize & LZW compress pixels
            mapFrameToIndexed(rgbaData, this.width, this.height, this.lut, this.indexedScratch);
            writeLZWIndexedPixels(s, this.indexedScratch);
        }

        addFrame(rgbaData, opts = null) {
            if (opts && opts.delayMs) {
                this.delayCs = Math.max(2, Math.round(opts.delayMs / 10));
            }
            const paletteSample = (opts && opts.paletteSample) ? opts.paletteSample : null;
            this.addFrameRGBA(rgbaData, paletteSample);
        }

        finish() {
            if (!this.finished) {
                this.stream.writeByte(0x3B); // GIF Trailer
                this._cachedBytes = this.stream.toUint8Array();
                this.finished = true;
            }
            return this._cachedBytes;
        }

        finishUint8Array() {
            return this.finish();
        }

        finishBlob(BlobCtor = (typeof Blob !== 'undefined' ? Blob : null)) {
            const bytes = this.finish();
            if (BlobCtor) {
                return new BlobCtor([bytes], { type: 'image/gif' });
            }
            return bytes;
        }
    }

    ChronosGifEncoder.ChronosGifEncoder = ChronosGifEncoder;
    root.ChronosGifEncoder = ChronosGifEncoder;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = ChronosGifEncoder;
    }
})(typeof globalThis !== 'undefined' ? globalThis : window);
