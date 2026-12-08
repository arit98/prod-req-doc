/**
 * Starter artwork for a freshly configured product.
 *
 * Not a blank canvas — every division opens with a sensible layout (giant
 * race number, two-line stamp copy, podium engraving block …) that already
 * sits inside the printable zone, so the first proof is one edit away.
 */

import { DIVISIONS } from '../catalog/divisions';
import type { Config, ProductDef } from '../catalog/types';
import { buildZones, printableZone } from './zones';
import type { DesignDoc, DesignElement, TextElement } from './types';

let elementCounter = 0;

/**
 * Stable-enough element id generator. Uses an incrementing counter + random
 * suffix — deliberately avoiding `crypto.randomUUID`, which is flagged as an
 * unstable value during static prerendering of client components.
 */
const uid = (prefix: string): string => `${prefix}-${(elementCounter++).toString(36)}`;

function text(partial: Partial<TextElement> & Pick<TextElement, 'text'>): TextElement {
  return {
    id: uid('el'),
    kind: 'text',
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    rotation: 0,
    opacity: 1,
    fontFamily: 'sans',
    fontWeight: 'normal',
    fontStyle: 'normal',
    fontSize: 5,
    lineHeight: 1.1,
    align: 'center',
    valign: 'middle',
    color: '#111111',
    uppercase: false,
    ...partial,
  };
}

export function createDefaultDoc(
  product: ProductDef,
  size: { w: number; h: number },
  config: Config = {},
): DesignDoc {
  const zones = buildZones(product, size, config);
  const area = printableZone(zones);
  const accent = DIVISIONS[product.division]?.accent ?? '#ff5500';
  const elements: DesignElement[] = [];

  const has = (key: string) => (product.mergeFields ?? []).some((f) => f.key === key);

  switch (product.division) {
    case 'race-numbers': {
      elements.push(
        text({
          text: has('number') ? '{{number}}' : '147',
          x: area.x,
          y: area.y + area.h * 0.04,
          w: area.w,
          h: area.h * 0.6,
          fontSize: Math.min(area.h * 0.52, area.w * 0.44),
          fontWeight: 'bold',
          color: '#111111',
          uppercase: true,
        }),
      );
      elements.push(
        text({
          text: has('name') ? '{{name}}' : 'RIDER NAME',
          x: area.x,
          y: area.y + area.h * 0.68,
          w: area.w,
          h: area.h * 0.16,
          fontSize: Math.max(3, Math.min(area.h * 0.11, area.w * 0.08)),
          fontWeight: 'bold',
          color: accent,
          uppercase: true,
        }),
      );
      if (has('club')) {
        elements.push(
          text({
            text: '{{club}}',
            x: area.x,
            y: area.y + area.h * 0.85,
            w: area.w,
            h: area.h * 0.12,
            fontSize: Math.max(2.5, Math.min(area.h * 0.07, area.w * 0.06)),
            color: '#444444',
            uppercase: true,
          }),
        );
      }
      break;
    }

    case 'mtb-boards': {
      elements.push(
        text({
          text: has('number') ? '{{number}}' : '7',
          x: area.x,
          y: area.y,
          w: area.w,
          h: area.h * 0.66,
          fontSize: Math.min(area.h * 0.58, area.w * 0.4),
          fontWeight: 'bold',
          color: '#111111',
        }),
      );
      elements.push(
        text({
          text: has('rider') ? '{{rider}}' : 'RIDER',
          x: area.x,
          y: area.y + area.h * 0.68,
          w: area.w,
          h: area.h * 0.18,
          fontSize: Math.max(3, Math.min(area.h * 0.12, area.w * 0.07)),
          fontWeight: 'bold',
          color: accent,
          uppercase: true,
        }),
      );
      elements.push({
        id: uid('el'),
        kind: 'rect',
        x: area.x,
        y: area.y + area.h * 0.9,
        w: area.w,
        h: Math.max(2, area.h * 0.05),
        rotation: 0,
        opacity: 1,
        fill: '#111111',
        stroke: 'transparent',
        strokeWidth: 0,
        radius: 0,
      });
      break;
    }

    case 'labels': {
      elements.push(
        text({
          text: has('sku') ? '{{sku}}' : 'YOUR LOGO',
          x: area.x,
          y: area.y + area.h * 0.08,
          w: area.w,
          h: area.h * 0.42,
          fontSize: Math.min(area.h * 0.3, area.w * 0.16),
          fontWeight: 'bold',
          color: '#111111',
          uppercase: true,
        }),
      );
      elements.push(
        text({
          text: has('description') ? '{{description}}' : product.tagline,
          x: area.x,
          y: area.y + area.h * 0.54,
          w: area.w,
          h: area.h * 0.36,
          fontSize: Math.max(2.2, Math.min(area.h * 0.16, area.w * 0.07)),
          color: '#333333',
        }),
      );
      break;
    }

    case 'stamps': {
      const first = has('line1') ? '{{line1}}' : 'RECEIVED';
      const second = has('line2') ? '{{line2}}' : '{{date}}';
      elements.push(
        text({
          text: first,
          x: area.x,
          y: area.y + area.h * 0.06,
          w: area.w,
          h: area.h * 0.5,
          fontSize: Math.min(area.h * 0.42, area.w * 0.16),
          fontWeight: 'bold',
          color: '#111111',
          uppercase: true,
        }),
      );
      elements.push(
        text({
          text: second,
          x: area.x,
          y: area.y + area.h * 0.56,
          w: area.w,
          h: area.h * 0.36,
          fontSize: Math.max(2, Math.min(area.h * 0.3, area.w * 0.11)),
          color: '#111111',
          uppercase: true,
        }),
      );
      break;
    }

    case 'trophies': {
      elements.push(
        text({
          text: has('recipient') ? '{{recipient}}' : 'WINNER NAME',
          x: area.x,
          y: area.y + area.h * 0.08,
          w: area.w,
          h: area.h * 0.3,
          fontSize: Math.min(area.h * 0.16, area.w * 0.11),
          fontWeight: 'bold',
          fontFamily: 'serif',
          color: '#1a1a1a',
        }),
      );
      elements.push(
        text({
          text: has('achievement') ? '{{achievement}}' : '1st Place',
          x: area.x,
          y: area.y + area.h * 0.4,
          w: area.w,
          h: area.h * 0.24,
          fontSize: Math.max(2.4, Math.min(area.h * 0.1, area.w * 0.08)),
          fontFamily: 'serif',
          fontStyle: 'italic',
          color: '#333333',
        }),
      );
      elements.push(
        text({
          text: has('event') ? '{{event}}' : 'CHAMPIONSHIP',
          x: area.x,
          y: area.y + area.h * 0.66,
          w: area.w,
          h: area.h * 0.18,
          fontSize: Math.max(2, Math.min(area.h * 0.07, area.w * 0.06)),
          fontWeight: 'bold',
          fontFamily: 'serif',
          uppercase: true,
          color: '#555555',
        }),
      );
      elements.push(
        text({
          text: has('date') ? '{{date}}' : '2026',
          x: area.x,
          y: area.y + area.h * 0.84,
          w: area.w,
          h: area.h * 0.12,
          fontSize: Math.max(1.8, Math.min(area.h * 0.055, area.w * 0.05)),
          fontFamily: 'serif',
          color: '#666666',
        }),
      );
      break;
    }

    case 'laser-cut': {
      elements.push(
        text({
          text: has('room') ? '{{room}}' : 'YOUR TEXT',
          x: area.x,
          y: area.y + area.h * 0.14,
          w: area.w,
          h: area.h * 0.42,
          fontSize: Math.min(area.h * 0.26, area.w * 0.14),
          fontWeight: 'bold',
          color: '#1b1b1b',
          uppercase: true,
        }),
      );
      elements.push(
        text({
          text: has('detail') ? '{{detail}}' : product.name,
          x: area.x,
          y: area.y + area.h * 0.6,
          w: area.w,
          h: area.h * 0.24,
          fontSize: Math.max(2.4, Math.min(area.h * 0.1, area.w * 0.06)),
          color: '#444444',
        }),
      );
      break;
    }
  }

  return {
    version: 1,
    widthMm: size.w,
    heightMm: size.h,
    background: '#ffffff',
    zones,
    elements,
    meta: {
      productSlug: product.slug,
      preset: typeof config.preset === 'string' ? config.preset : undefined,
      config: { ...config },
    },
  };
}

/** Re-derives zones after a size/parameter change, keeping elements legal. */
export function rebuildZones(doc: DesignDoc, product: ProductDef, size: { w: number; h: number }, config: Config): DesignDoc {
  return {
    ...doc,
    widthMm: size.w,
    heightMm: size.h,
    zones: buildZones(product, size, config),
    meta: { ...doc.meta, config: { ...config } },
  };
}
