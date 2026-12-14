// Text extraction, entirely in the browser: receipts never leave the device.
//  - PDFs: use the embedded text layer when there is one (e-tickets, hotel
//    folios), which is exact; otherwise render page 1 and OCR it.
//  - Images: light clean-up (greyscale, upscale small photos), then Tesseract OCR.
// Libraries are loaded from a CDN at pinned versions the first time they are needed.

const TESSERACT_VERSION = '5.1.1';
const PDFJS_VERSION = '4.10.38';
const CDN = 'https://cdn.jsdelivr.net/npm';

let tesseractPromise;
let workerPromise;
let pdfjsPromise;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.appendChild(s);
  });
}

async function getWorker(onProgress) {
  if (!tesseractPromise) tesseractPromise = loadScript(`${CDN}/tesseract.js@${TESSERACT_VERSION}/dist/tesseract.min.js`);
  await tesseractPromise;
  if (!workerPromise) {
    workerPromise = window.Tesseract.createWorker('eng', 1, {
      workerPath: `${CDN}/tesseract.js@${TESSERACT_VERSION}/dist/worker.min.js`,
      corePath: `${CDN}/tesseract.js-core@${TESSERACT_VERSION}`,
      langPath: `${CDN}/@tesseract.js-data/eng@1.0.0/4.0.0_best_int`,
      logger: (m) => currentLogger && currentLogger(m),
    }).then(async (w) => {
      // PSM 6 (one uniform block) keeps right-aligned prices on the same line as their labels;
      // the default page segmentation drops that column on typical till receipts.
      await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
      return w;
    });
  }
  currentLogger = onProgress;
  return workerPromise;
}
let currentLogger = null;

async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(/* webpackIgnore: true */ `${CDN}/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.mjs`).then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = `${CDN}/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`;
      return lib;
    });
  }
  return pdfjsPromise;
}

function fileToImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => reject(new Error(`${file.name}: this image format cannot be read by the browser (try JPG or PNG)`));
    img.src = url;
  });
}

/** Greyscale and upscale so that small phone photos OCR better. Returns a canvas. */
function prepare(source, width, height) {
  const scale = Math.min(3, Math.max(1, 1600 / width));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.filter = 'grayscale(1) contrast(1.3)';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function pdfText(file, onProgress) {
  const pdfjs = await getPdfjs();
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = Math.min(doc.numPages, 3);
  let text = '';
  for (let p = 1; p <= pages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Rebuild lines from text items using their y position.
    let lastY = null;
    for (const item of content.items) {
      const y = Math.round(item.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) text += '\n';
      else if (lastY !== null) text += ' ';
      text += item.str;
      lastY = y;
    }
    text += '\n';
  }
  if (text.replace(/\s/g, '').length > 30) {
    return { text, method: 'PDF text layer', confidence: 100, preview: await renderPdfPage(doc, 1) };
  }
  // Scanned PDF: render page 1 and OCR it.
  const canvas = await renderPdfPage(doc, 1, 2);
  const ocr = await ocrCanvas(canvas, onProgress);
  return { ...ocr, method: 'OCR of scanned PDF', preview: canvas.toDataURL('image/jpeg', 0.7) };
}

async function renderPdfPage(doc, n, scale = 1) {
  const page = await doc.getPage(n);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  return scale === 1 ? canvas.toDataURL('image/jpeg', 0.7) : canvas;
}

async function ocrCanvas(canvas, onProgress) {
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(canvas);
  return { text: data.text, confidence: Math.round(data.confidence), method: 'OCR' };
}

/** Extract text from an image or PDF File. */
export async function extractText(file, onProgress = () => {}) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return pdfText(file, onProgress);
  const { img, url } = await fileToImage(file);
  const canvas = prepare(img, img.naturalWidth, img.naturalHeight);
  const ocr = await ocrCanvas(canvas, onProgress);
  return { ...ocr, preview: url };
}

/** SHA-256 of a file, used to warn about receipts that were already claimed. */
export async function fileHash(file) {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
