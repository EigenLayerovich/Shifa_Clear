import { redactClinicalPII, type PiiRedactionResult } from './piiRedactor';

export interface ClientPdfRedactionOutcome {
  /** True when readable clinical text was extracted locally from the digital PDF & scrubbed on-device */
  extractedLocally: boolean;
  sanitizedText: string;
  redactionCount: number;
  redactedCategories: string[];
  extractedCharCount: number;
}

/**
 * Inflates a zlib/deflate-compressed PDF stream using standard Web Compression Streams API
 * (supported in all modern browsers and Node 20+, zero external CDN workers or WASM required).
 */
async function inflatePdfStream(compressed: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;

  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(compressed.byteLength);
      copy.set(compressed);
      writer.write(copy).catch(() => {});
      writer.close().catch(() => {});

      const reader = ds.readable.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.byteLength;
          // Guard against zip-bomb / malformed PDF streams (> 5 MB per stream)
          if (total > 5 * 1024 * 1024) {
            await reader.cancel().catch(() => {});
            return null;
          }
        }
      }
      const out = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        out.set(c, offset);
        offset += c.byteLength;
      }
      return out;
    } catch {
      // Try next format
    }
  }
  return null;
}

function unescapePdfLiteral(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = raw[++i];
    if (next === undefined) break;
    switch (next) {
      case 'n':
        out += '\n';
        break;
      case 'r':
        out += '\r';
        break;
      case 't':
        out += '\t';
        break;
      case 'b':
      case 'f':
        break;
      case '(':
      case ')':
      case '\\':
        out += next;
        break;
      case '\r':
        if (raw[i + 1] === '\n') i++;
        break;
      case '\n':
        break;
      default: {
        // Octal escape \ddd
        if (next >= '0' && next <= '7') {
          let oct = next;
          for (let k = 0; k < 2 && i + 1 < raw.length; k++) {
            const d = raw[i + 1];
            if (d >= '0' && d <= '7') {
              oct += d;
              i++;
            } else {
              break;
            }
          }
          out += String.fromCharCode(parseInt(oct, 8));
        } else {
          out += next;
        }
      }
    }
  }
  return out;
}

function decodePdfHex(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length < 2) return '';
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 2) {
    const byte = parseInt(clean.slice(i, i + 2).padEnd(2, '0'), 16);
    if (!Number.isNaN(byte)) bytes.push(byte);
  }
  // UTF-16BE BOM (FE FF)
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  return bytes.map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : ' ')).join('');
}

function extractTextFromContentStream(streamText: string): string {
  const lines: string[] = [];
  // Find BT ... ET text blocks
  const btRegex = /\bBT\b([\s\S]*?)\bET\b/g;
  let match: RegExpExecArray | null;

  while ((match = btRegex.exec(streamText)) !== null) {
    const block = match[1];
    const parts: string[] = [];

    // Extract text from TJ arrays `[ (abc) -12 (def) ] TJ`, single `(abc) Tj` / `<hex> Tj`, and line-break operators (`T*`, `Td`, `TD`)
    const tokenRegex = /\[((?:[^\]\\]|\\.|\[[^\]]*\])*)\]\s*TJ|\(((?:[^)\\]|\\.)*)\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]+)>\s*Tj|(?:^|\s)T\*(?=\s|$)|\b(?:Td|TD)\b/g;
    let tok: RegExpExecArray | null;
    while ((tok = tokenRegex.exec(block)) !== null) {
      if (tok[1] !== undefined) {
        // Parse inner strings inside TJ array
        const inner = tok[1];
        const innerRegex = /\(((?:[^)\\]|\\.)*)\)|<([0-9A-Fa-f\s]+)>|(-?\d+(?:\.\d+)?)/g;
        let innerMatch: RegExpExecArray | null;
        while ((innerMatch = innerRegex.exec(inner)) !== null) {
          if (innerMatch[1] !== undefined) {
            parts.push(unescapePdfLiteral(innerMatch[1]));
          } else if (innerMatch[2] !== undefined) {
            parts.push(decodePdfHex(innerMatch[2]));
          } else if (innerMatch[3] !== undefined && Number(innerMatch[3]) < -180) {
            // Wide negative kerning offset represents a word space in PDF TJ arrays
            parts.push(' ');
          }
        }
      } else if (tok[2] !== undefined) {
        parts.push(unescapePdfLiteral(tok[2]));
      } else if (tok[3] !== undefined) {
        parts.push(decodePdfHex(tok[3]));
      } else {
        parts.push('\n');
      }
    }

    const joined = parts
      .join('')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (joined) lines.push(joined);
  }

  return lines.join('\n');
}

function bytesToLatin1(bytes: Uint8Array): string {
  // Chunked conversion avoids call-stack limits on large buffers
  let out = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    out += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunkSize)));
  }
  return out;
}

/**
 * Heuristic check verifying that extracted PDF text contains genuine human-readable clinical
 * content (and NOT garbled custom-CID font bytes from a scanned/embedded-subset PDF).
 */
function looksLikeReadableClinicalText(text: string): boolean {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 70) return false;

  const printableMatches = cleaned.match(/[A-Za-z0-9\u0600-\u06FF.,:%/<>()+\-]/g) || [];
  const printableRatio = printableMatches.length / cleaned.length;
  if (printableRatio < 0.72) return false;

  // Must contain recognizable lab, unit, clinical, or prescription terminology
  const clinicalSignal =
    /\b(glucose|hba1c|hemoglobin|haemoglobin|hb|potassium|sodium|creatinine|egfr|cholesterol|ldl|hdl|triglycerides|alt|ast|tsh|vitamin|ferritin|platelet|wbc|rbc|inr|bilirubin|urea|uric|calcium|mg\/dl|mmol\/l|umol\/l|u\/l|g\/l|g\/dl|mg|mcg|tablet|capsule|prescription|lab|report|patient|result|reference|range)\b/i;
  return clinicalSignal.test(cleaned);
}

/**
 * On-Device UAE PDPL Digital PDF Extractor & PII Scrubber.
 *
 * Extracts selectable text directly from digital UAE hospital PDFs on-device (no raw PDF
 * uploaded to external servers when text extraction succeeds) and scrubs Emirates IDs,
 * names, MRNs, DOBs, phone numbers, and addresses via `redactClinicalPII`.
 *
 * Returns `extractedLocally: false` for scanned image-only PDFs or unsupported custom-encoded
 * fonts so the caller can seamlessly fall back to multimodal OCR.
 */
export async function extractAndRedactDigitalPdf(
  pdfBytes: Uint8Array,
): Promise<ClientPdfRedactionOutcome> {
  try {
    // Quick PDF header check (`%PDF-`)
    if (
      pdfBytes.length < 32 ||
      pdfBytes[0] !== 0x25 ||
      pdfBytes[1] !== 0x50 ||
      pdfBytes[2] !== 0x44 ||
      pdfBytes[3] !== 0x46
    ) {
      return {
        extractedLocally: false,
        sanitizedText: '',
        redactionCount: 0,
        redactedCategories: [],
        extractedCharCount: 0,
      };
    }

    const latin = bytesToLatin1(pdfBytes);
    const extractedSections: string[] = [];

    // Locate each `stream ... endstream` block and inspect preceding dictionary for FlateDecode
    let cursor = 0;
    let streamCount = 0;
    while (cursor < latin.length && streamCount < 120) {
      const streamIdx = latin.indexOf('stream', cursor);
      if (streamIdx === -1) break;

      const dictWindow = latin.slice(Math.max(0, streamIdx - 320), streamIdx);
      let dataStart = streamIdx + 6;
      if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
      else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1;
      else {
        cursor = streamIdx + 6;
        continue;
      }

      const endIdx = latin.indexOf('endstream', dataStart);
      if (endIdx === -1) break;
      streamCount++;

      // Skip image/font binary streams (DCTDecode, JPXDecode, etc.)
      const isImageOrFont = /\/Subtype\s*\/Image|\/DCTDecode|\/JPXDecode|\/CCITTFaxDecode/i.test(
        dictWindow,
      );
      if (!isImageOrFont) {
        const isFlate = /\/FlateDecode/i.test(dictWindow);
        let streamContent: string | null = null;
        if (isFlate) {
          // Strip trailing CR/LF/whitespace before `endstream` — Web DecompressionStream rejects trailing bytes after zlib checksum
          let sliceEnd = endIdx;
          while (
            sliceEnd > dataStart &&
            (pdfBytes[sliceEnd - 1] === 0x0a || pdfBytes[sliceEnd - 1] === 0x0d || pdfBytes[sliceEnd - 1] === 0x20)
          ) {
            sliceEnd--;
          }
          const rawSlice = pdfBytes.subarray(dataStart, sliceEnd);
          const inflated = await inflatePdfStream(rawSlice);
          if (inflated) {
            streamContent = bytesToLatin1(inflated);
          }
        } else {
          streamContent = latin.slice(dataStart, endIdx);
        }

        if (streamContent && streamContent.includes('BT') && streamContent.includes('ET')) {
          const txt = extractTextFromContentStream(streamContent);
          if (txt) extractedSections.push(txt);
        }
      }

      cursor = endIdx + 9;
    }

    const rawExtracted = extractedSections
      .join('\n')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!looksLikeReadableClinicalText(rawExtracted)) {
      return {
        extractedLocally: false,
        sanitizedText: '',
        redactionCount: 0,
        redactedCategories: [],
        extractedCharCount: rawExtracted.length,
      };
    }

    const redacted: PiiRedactionResult = redactClinicalPII(rawExtracted);
    return {
      extractedLocally: true,
      sanitizedText: redacted.sanitizedText,
      redactionCount: redacted.redactionCount,
      redactedCategories: redacted.categories,
      extractedCharCount: rawExtracted.length,
    };
  } catch {
    return {
      extractedLocally: false,
      sanitizedText: '',
      redactionCount: 0,
      redactedCategories: [],
      extractedCharCount: 0,
    };
  }
}
