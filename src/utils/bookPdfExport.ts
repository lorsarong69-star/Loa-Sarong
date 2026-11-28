import { getBookTemplate } from '../data/bookTemplates';
import type { BookPage, BookProject, IllustrationTransform, PdfExportMode } from '../types/book';
import {
  buildPdfFilename,
  computeIllustrationDrawRect,
  getTrimDimensionsMm,
  normalizeIllustrationTransform,
  wrapStoryTextLines,
} from './bookUtils';

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawTransformedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  backdropColor: string,
  transform?: Partial<IllustrationTransform>,
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  ctx.fillStyle = backdropColor;
  ctx.fillRect(x, y, w, h);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const rect = computeIllustrationDrawRect(
    img.naturalWidth || 1200,
    img.naturalHeight || 900,
    x,
    y,
    w,
    h,
    transform,
  );
  ctx.drawImage(img, rect.drawX, rect.drawY, rect.drawW, rect.drawH);
  ctx.restore();
}

function drawPrintCropMarks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  margin: number,
) {
  const mark = Math.round(margin * 0.45);
  const gap = Math.round(margin * 0.16);
  ctx.save();
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = Math.max(1.2, width * 0.0012);

  // Top-left
  ctx.beginPath();
  ctx.moveTo(margin - gap - mark, margin);
  ctx.lineTo(margin - gap, margin);
  ctx.moveTo(margin, margin - gap - mark);
  ctx.lineTo(margin, margin - gap);
  // Top-right
  ctx.moveTo(width - margin + gap, margin);
  ctx.lineTo(width - margin + gap + mark, margin);
  ctx.moveTo(width - margin, margin - gap - mark);
  ctx.lineTo(width - margin, margin - gap);
  // Bottom-left
  ctx.moveTo(margin - gap - mark, height - margin);
  ctx.lineTo(margin - gap, height - margin);
  ctx.moveTo(margin, height - margin + gap);
  ctx.lineTo(margin, height - margin + gap + mark);
  // Bottom-right
  ctx.moveTo(width - margin + gap, height - margin);
  ctx.lineTo(width - margin + gap + mark, height - margin);
  ctx.moveTo(width - margin, height - margin + gap);
  ctx.lineTo(width - margin, height - margin + gap + mark);
  ctx.stroke();
  ctx.restore();
}

async function renderPageToCanvasDataUrl(
  project: BookProject,
  page: BookPage,
  pageIndex: number,
  mode: PdfExportMode,
): Promise<string> {
  const trim = getTrimDimensionsMm(project.trimSize);
  const template = getBookTemplate(project.templateId);
  const transform = normalizeIllustrationTransform(page.illustrationTransform);

  // True 300-DPI print-ready rasterization (150 DPI for crisp lightweight digital reading)
  const dpi = mode === 'print' ? 300 : 150;
  const pxPerMm = dpi / 25.4;
  const canvasWidth = Math.round(trim.widthMm * pxPerMm);
  const canvasHeight = Math.round(trim.heightMm * pxPerMm);

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas for PDF rendering.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const fontFamily = '"Kantumruy Pro", "Noto Sans Khmer", "Plus Jakarta Sans", system-ui, sans-serif';
  const scaleFactor =
    project.fontScale === 'extra-large' ? 1.18 : project.fontScale === 'large' ? 1.08 : 0.96;

  // Background paper
  ctx.fillStyle = page.backgroundTint || template.paperBg;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  const outerMargin = Math.round(canvasWidth * (mode === 'print' ? 0.068 : 0.055));
  const innerX = outerMargin;
  const innerY = outerMargin;
  const innerW = canvasWidth - outerMargin * 2;
  const innerH = canvasHeight - outerMargin * 2;

  // Decorative inner storybook border
  ctx.save();
  drawRoundedRect(
    ctx,
    innerX - outerMargin * 0.18,
    innerY - outerMargin * 0.18,
    innerW + outerMargin * 0.36,
    innerH + outerMargin * 0.36,
    Math.round(canvasWidth * 0.018),
  );
  ctx.strokeStyle = template.borderColor;
  ctx.lineWidth = Math.max(1.5, canvasWidth * 0.002);
  ctx.stroke();
  ctx.restore();

  if (mode === 'print') {
    drawPrintCropMarks(ctx, canvasWidth, canvasHeight, Math.round(outerMargin * 0.6));
  }

  const img = await loadImageElement(page.illustrationDataUrl);
  const baseFontPx = Math.round(canvasWidth * 0.025 * scaleFactor);
  const titleFontPx = Math.round(canvasWidth * 0.036 * scaleFactor);
  const secondaryFontPx = Math.round(canvasWidth * 0.021 * scaleFactor);
  const cornerRadius = Math.round(canvasWidth * 0.02);

  const drawTextBlock = (
    x: number,
    y: number,
    w: number,
    maxH: number,
    options: { centered?: boolean; invertBg?: boolean; isCover?: boolean } = {},
  ) => {
    let cursorY = y;
    const align: CanvasTextAlign = options.centered ? 'center' : 'left';
    const textX = options.centered ? x + w / 2 : x;

    ctx.textAlign = align;
    ctx.textBaseline = 'top';

    if (page.title.trim()) {
      const headingSize = options.isCover ? Math.round(titleFontPx * 1.25) : titleFontPx;
      ctx.font = `700 ${headingSize}px ${fontFamily}`;
      ctx.fillStyle = options.invertBg ? '#FFFFFF' : template.headingColor;
      const titleLines = wrapStoryTextLines(page.title, w, (s) => ctx.measureText(s).width);
      for (const line of titleLines.slice(0, 3)) {
        ctx.fillText(line, textX, cursorY);
        cursorY += headingSize * 1.38;
      }
      cursorY += Math.round(baseFontPx * 0.45);
    }

    if (page.text.trim() && cursorY < y + maxH) {
      ctx.font = `500 ${baseFontPx}px ${fontFamily}`;
      ctx.fillStyle = options.invertBg ? '#F8FAFC' : template.bodyColor;
      const bodyLines = wrapStoryTextLines(page.text, w, (s) => ctx.measureText(s).width);
      for (const line of bodyLines) {
        if (cursorY + baseFontPx * 1.45 > y + maxH) break;
        ctx.fillText(line, textX, cursorY);
        cursorY += baseFontPx * 1.52;
      }
      cursorY += Math.round(baseFontPx * 0.45);
    }

    if (page.secondaryText.trim() && cursorY < y + maxH) {
      ctx.font = `400 ${secondaryFontPx}px ${fontFamily}`;
      ctx.fillStyle = options.invertBg ? '#E2E8F0' : template.secondaryColor;
      const secLines = wrapStoryTextLines(page.secondaryText, w, (s) => ctx.measureText(s).width);
      for (const line of secLines) {
        if (cursorY + secondaryFontPx * 1.45 > y + maxH) break;
        ctx.fillText(line, textX, cursorY);
        cursorY += secondaryFontPx * 1.5;
      }
    }
  };

  if (page.layout === 'cover') {
    const artH = Math.round(innerH * 0.58 * transform.frameScale);
    if (img) {
      drawTransformedImage(ctx, img, innerX, innerY, innerW, artH, cornerRadius, template.accentBg, transform);
    } else {
      ctx.fillStyle = template.accentBg;
      drawRoundedRect(ctx, innerX, innerY, innerW, artH, cornerRadius);
      ctx.fill();
    }

    drawTextBlock(
      innerX + innerW * 0.04,
      innerY + artH + innerH * 0.045,
      innerW * 0.92,
      innerH - artH - innerH * 0.1,
      { centered: true, isCover: true },
    );

    // Author credit at bottom of cover
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${Math.round(secondaryFontPx * 0.95)}px ${fontFamily}`;
    ctx.fillStyle = template.accentColor;
    ctx.fillText(`By ${project.author || 'Samleng Studio'}`, innerX + innerW / 2, innerY + innerH - 8);
  } else if (page.layout === 'full-bleed') {
    if (img) {
      drawTransformedImage(ctx, img, innerX, innerY, innerW, innerH, cornerRadius, template.accentBg, transform);
    } else {
      ctx.fillStyle = template.accentBg;
      drawRoundedRect(ctx, innerX, innerY, innerW, innerH, cornerRadius);
      ctx.fill();
    }
    const cardH = Math.round(innerH * 0.34);
    const cardY = innerY + innerH - cardH - Math.round(innerH * 0.03);
    const cardX = innerX + Math.round(innerW * 0.04);
    const cardW = Math.round(innerW * 0.92);
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cornerRadius);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.93)';
    ctx.fill();
    ctx.restore();
    drawTextBlock(
      cardX + Math.round(cardW * 0.04),
      cardY + Math.round(cardH * 0.1),
      cardW * 0.92,
      cardH * 0.84,
    );
  } else if (page.layout === 'background-scene') {
    if (img) {
      drawTransformedImage(ctx, img, innerX, innerY, innerW, innerH, cornerRadius, template.accentBg, transform);
    } else {
      ctx.fillStyle = template.accentBg;
      drawRoundedRect(ctx, innerX, innerY, innerW, innerH, cornerRadius);
      ctx.fill();
    }
    const cardW = Math.round(innerW * 0.84);
    const cardH = Math.round(innerH * 0.56);
    const cardX = innerX + Math.round((innerW - cardW) / 2);
    const cardY = innerY + Math.round((innerH - cardH) / 2);
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cornerRadius);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.fill();
    ctx.restore();
    drawTextBlock(
      cardX + Math.round(cardW * 0.06),
      cardY + Math.round(cardH * 0.12),
      cardW * 0.88,
      cardH * 0.78,
      { centered: true },
    );
  } else if (page.layout === 'image-left' || page.layout === 'image-right') {
    const gap = Math.round(innerW * 0.04);
    const artW = Math.round((innerW - gap) * 0.58 * transform.frameScale);
    const textW = innerW - gap - artW;
    const artX = page.layout === 'image-left' ? innerX : innerX + textW + gap;
    const textX = page.layout === 'image-left' ? innerX + artW + gap : innerX;
    const contentH = innerH - Math.round(innerH * 0.06);

    if (img) {
      drawTransformedImage(ctx, img, artX, innerY, artW, contentH, cornerRadius, template.accentBg, transform);
    } else {
      ctx.fillStyle = template.accentBg;
      drawRoundedRect(ctx, artX, innerY, artW, contentH, cornerRadius);
      ctx.fill();
    }
    drawTextBlock(textX, innerY + Math.round(contentH * 0.06), textW, contentH * 0.9);
  } else if (page.layout === 'text-only') {
    // Decorative accent bar
    const barW = Math.round(innerW * 0.18);
    ctx.fillStyle = template.accentColor;
    drawRoundedRect(
      ctx,
      innerX + (innerW - barW) / 2,
      innerY + Math.round(innerH * 0.12),
      barW,
      Math.max(4, Math.round(canvasWidth * 0.005)),
      4,
    );
    ctx.fill();

    drawTextBlock(
      innerX + Math.round(innerW * 0.08),
      innerY + Math.round(innerH * 0.18),
      innerW * 0.84,
      innerH * 0.68,
      { centered: true },
    );
  } else {
    // Default: image-top
    const artH = Math.round(innerH * 0.56 * transform.frameScale);
    if (img) {
      drawTransformedImage(ctx, img, innerX, innerY, innerW, artH, cornerRadius, template.accentBg, transform);
    } else {
      ctx.fillStyle = template.accentBg;
      drawRoundedRect(ctx, innerX, innerY, innerW, artH, cornerRadius);
      ctx.fill();
    }
    drawTextBlock(
      innerX + Math.round(innerW * 0.02),
      innerY + artH + Math.round(innerH * 0.04),
      innerW * 0.96,
      innerH - artH - Math.round(innerH * 0.09),
    );
  }

  // Page footer number (except cover)
  if (page.layout !== 'cover') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${Math.round(canvasWidth * 0.016)}px ${fontFamily}`;
    ctx.fillStyle = template.secondaryColor;
    ctx.fillText(`${pageIndex + 1}`, canvasWidth / 2, canvasHeight - Math.round(outerMargin * 0.35));
  }

  return canvas.toDataURL('image/jpeg', mode === 'print' ? 0.97 : 0.9);
}

/**
 * Exports the completed Kids' Book project as a multi-page PDF ready for digital reading
 * or high-DPI printing (with Khmer & English font shaping preserved via Canvas2D).
 */
export async function exportBookToPdf(
  project: BookProject,
  mode: PdfExportMode,
  onProgress?: (current: number, total: number) => void,
): Promise<string> {
  if (!project.pages.length) {
    throw new Error('Add at least one page before exporting a PDF.');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const { jsPDF } = await import('jspdf');
  const trim = getTrimDimensionsMm(project.trimSize);

  const pdf = new jsPDF({
    orientation: trim.orientation,
    unit: 'mm',
    format: [trim.widthMm, trim.heightMm],
    compress: true,
  });

  pdf.setProperties({
    title: project.title,
    subject: project.subtitle || 'Children Storybook',
    author: project.author || 'Samleng Kids Studio',
    creator: 'Samleng Kids Book Design',
  });

  for (let i = 0; i < project.pages.length; i++) {
    onProgress?.(i + 1, project.pages.length);
    const imgDataUrl = await renderPageToCanvasDataUrl(project, project.pages[i], i, mode);
    if (i > 0) {
      pdf.addPage([trim.widthMm, trim.heightMm], trim.orientation);
    }
    pdf.addImage(imgDataUrl, 'JPEG', 0, 0, trim.widthMm, trim.heightMm, undefined, 'FAST');
  }

  const filename = buildPdfFilename(project.title, mode);
  pdf.save(filename);
  return filename;
}
