import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IParagraphOptions,
} from 'docx';

type ParagraphChild = TextRun | ExternalHyperlink | ImageRun;

/** Tiptap/ProseMirror JSON node. */
export interface JNode {
  type: string;
  attrs?: Record<string, any>;
  content?: JNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, any> }[];
}

const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;
const MM_TO_TWIPS = 56.7;

type ImgInfo = { data: Uint8Array; type: 'png' | 'jpg' | 'gif' | 'bmp'; width: number; height: number };

const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];

function toHalfPoints(size?: string): number | undefined {
  if (!size) return undefined;
  const n = parseFloat(size);
  if (Number.isNaN(n)) return undefined;
  const pt = size.endsWith('px') ? n * 0.75 : n;
  return Math.round(pt * 2);
}

function toHex(color?: string): string | undefined {
  if (!color) return undefined;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.slice(1);
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (m) return [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('');
  return undefined;
}

async function loadImage(src: string, maxWidthPx: number): Promise<ImgInfo | null> {
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    const data = new Uint8Array(await blob.arrayBuffer());
    const t = blob.type.includes('png') ? 'png' : blob.type.includes('gif') ? 'gif' : blob.type.includes('bmp') ? 'bmp' : 'jpg';
    const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = reject;
      img.src = URL.createObjectURL(blob);
    });
    const scale = Math.min(1, maxWidthPx / dims.w);
    return { data, type: t, width: Math.round(dims.w * scale), height: Math.round(dims.h * scale) };
  } catch {
    return null; // e.g. cross-origin image without CORS - skipped
  }
}

function collectImages(node: JNode, out: Set<string>) {
  if (node.type === 'image' && node.attrs?.src) out.add(node.attrs.src);
  node.content?.forEach((c) => collectImages(c, out));
}

class Builder {
  private orderedInstance = 0;
  constructor(private images: Map<string, ImgInfo | null>, private contentWidthTwips: number) {}

  inline(nodes: JNode[] = []): ParagraphChild[] {
    const out: ParagraphChild[] = [];
    for (const n of nodes) {
      if (n.type === 'text') {
        const marks = n.marks ?? [];
        const has = (t: string) => marks.some((m) => m.type === t);
        const ts = marks.find((m) => m.type === 'textStyle')?.attrs ?? {};
        const link = marks.find((m) => m.type === 'link');
        const runOpts = {
          text: n.text ?? '',
          bold: has('bold'),
          italics: has('italic'),
          underline: has('underline') || link ? {} : undefined,
          strike: has('strike'),
          color: link ? '4F46E5' : toHex(ts.color),
          size: toHalfPoints(ts.fontSize),
          font: ts.fontFamily ? String(ts.fontFamily).split(',')[0].replace(/['"]/g, '').trim() : has('code') ? 'Courier New' : undefined,
        };
        if (link?.attrs?.href) {
          out.push(new ExternalHyperlink({ link: link.attrs.href, children: [new TextRun(runOpts)] }));
        } else {
          out.push(new TextRun(runOpts));
        }
      } else if (n.type === 'hardBreak') {
        out.push(new TextRun({ text: '', break: 1 }));
      } else if (n.type === 'image') {
        const img = this.images.get(n.attrs?.src);
        if (img) out.push(this.imageRun(img));
      }
    }
    return out;
  }

  private imageRun(img: ImgInfo): ImageRun {
    return new ImageRun({ type: img.type, data: img.data, transformation: { width: img.width, height: img.height } } as any);
  }

  blocks(nodes: JNode[] = [], ctx: { listRef?: string; level?: number; instance?: number; indent?: number } = {}): (Paragraph | Table)[] {
    const out: (Paragraph | Table)[] = [];
    for (const n of nodes) {
      const align = n.attrs?.textAlign ? ALIGN[n.attrs.textAlign] : undefined;
      const base: Partial<IParagraphOptions> = {
        ...(ctx.listRef ? { numbering: { reference: ctx.listRef, level: ctx.level ?? 0, instance: ctx.instance } } : {}),
        ...(ctx.indent ? { indent: { left: ctx.indent } } : {}),
      };

      switch (n.type) {
        case 'paragraph':
          out.push(new Paragraph({ ...base, alignment: align, children: this.inline(n.content) }));
          break;
        case 'heading': {
          const lvl = Math.min(Math.max((n.attrs?.level ?? 1) - 1, 0), 5);
          out.push(new Paragraph({ ...base, heading: HEADINGS[lvl], alignment: align, children: this.inline(n.content) }));
          break;
        }
        case 'bulletList':
        case 'orderedList': {
          const ref = n.type === 'bulletList' ? 'bullets' : 'numbers';
          const level = ctx.listRef ? (ctx.level ?? 0) + 1 : 0;
          const instance = ref === 'numbers' && level === 0 ? ++this.orderedInstance : ctx.instance;
          for (const item of n.content ?? []) {
            // first paragraph of a list item gets the number; nested lists go one level deeper
            let first = true;
            for (const child of item.content ?? []) {
              if (child.type === 'bulletList' || child.type === 'orderedList') {
                out.push(...this.blocks([child], { listRef: ref, level, instance }));
              } else if (first) {
                out.push(...this.blocks([child], { listRef: ref, level, instance }));
                first = false;
              } else {
                out.push(...this.blocks([child], { indent: 720 * (level + 1) }));
              }
            }
          }
          break;
        }
        case 'blockquote':
          out.push(...this.blocks(n.content, { ...ctx, indent: (ctx.indent ?? 0) + 720 }));
          break;
        case 'codeBlock':
          out.push(new Paragraph({
            ...base,
            children: (n.content ?? []).map((t) => new TextRun({ text: t.text ?? '', font: 'Courier New', size: 20 })),
          }));
          break;
        case 'horizontalRule':
          out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'auto', space: 1 } }, children: [] }));
          break;
        case 'image': {
          const img = this.images.get(n.attrs?.src);
          if (img) out.push(new Paragraph({ alignment: align, children: [this.imageRun(img)] }));
          break;
        }
        case 'table':
          out.push(this.table(n));
          break;
        default:
          if (n.content) out.push(...this.blocks(n.content, ctx));
      }
    }
    return out;
  }

  private table(n: JNode): Table {
    const rows = n.content ?? [];
    const cols = Math.max(1, ...rows.map((r) => (r.content ?? []).reduce((a, c) => a + (c.attrs?.colspan ?? 1), 0)));
    const colWidth = Math.floor(this.contentWidthTwips / cols);
    return new Table({
      width: { size: colWidth * cols, type: WidthType.DXA },
      columnWidths: Array(cols).fill(colWidth),
      rows: rows.map((r) => new TableRow({
        tableHeader: (r.content ?? []).every((c) => c.type === 'tableHeader'),
        children: (r.content ?? []).map((c) => {
          const span = c.attrs?.colspan ?? 1;
          let children = this.blocks(c.content).filter((b): b is Paragraph => b instanceof Paragraph);
          if (children.length === 0) children = [new Paragraph({ children: [] })];
          return new TableCell({
            columnSpan: span > 1 ? span : undefined,
            rowSpan: (c.attrs?.rowspan ?? 1) > 1 ? c.attrs!.rowspan : undefined,
            width: { size: colWidth * span, type: WidthType.DXA },
            shading: c.type === 'tableHeader' ? { fill: 'F1F5F9', type: ShadingType.CLEAR, color: 'auto' } : undefined,
            children,
          });
        }),
      })),
    });
  }
}

/** Builds a .docx Blob from the editor JSON. Runs fully in the browser. */
export async function buildDocx(doc: JNode, marginMm: number): Promise<Blob> {
  const marginTwips = Math.round(marginMm * MM_TO_TWIPS);
  const contentWidthTwips = A4_WIDTH_TWIPS - marginTwips * 2;
  const maxImgPx = Math.round((contentWidthTwips / 1440) * 96);

  const srcs = new Set<string>();
  collectImages(doc, srcs);
  const images = new Map<string, ImgInfo | null>();
  await Promise.all([...srcs].map(async (s) => images.set(s, await loadImage(s, maxImgPx))));

  const builder = new Builder(images, contentWidthTwips);
  const children = builder.blocks(doc.content);

  const levels = (format: (typeof LevelFormat)[keyof typeof LevelFormat], text: (l: number) => string) =>
    Array.from({ length: 9 }, (_, l) => ({
      level: l,
      format,
      text: text(l),
      alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } },
    }));

  const document = new Document({
    styles: {
      default: { document: { run: { font: 'Calibri', size: 22 } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { font: 'Calibri', size: 40, bold: true }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { font: 'Calibri', size: 32, bold: true }, paragraph: { spacing: { before: 200, after: 120 }, keepNext: true } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { font: 'Calibri', size: 26, bold: true }, paragraph: { spacing: { before: 160, after: 80 }, keepNext: true } },
      ],
    },
    numbering: {
      config: [
        { reference: 'bullets', levels: levels(LevelFormat.BULLET, (l) => (l % 2 === 0 ? '•' : '◦')) },
        { reference: 'numbers', levels: levels(LevelFormat.DECIMAL, (l) => `%${l + 1}.`) },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_WIDTH_TWIPS, height: A4_HEIGHT_TWIPS },
            margin: { top: marginTwips, bottom: marginTwips, left: marginTwips, right: marginTwips },
          },
        },
        children: children.length ? children : [new Paragraph({ children: [] })],
      },
    ],
  });
  return Packer.toBlob(document);
}
