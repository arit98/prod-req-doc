import type { Division, DivisionId } from './types';

/**
 * The six divisions. Accent colours are intentionally punchy and non-generic —
 * each division owns a colour token used in cards, chips and the pipeline.
 */
export const DIVISIONS: Record<DivisionId, Division> = {
  labels: {
    id: 'labels',
    name: 'Labels',
    short: 'Labels',
    tagline: 'Die-cut, weatherproof, barcoded.',
    description:
      'Roll and sheet labels cut to any size you can describe. Waterproof polyester for the outdoors, gloss paper for the shelf, and variable-data barcodes merged straight from your CSV.',
    accent: '#FF5C1A',
    process: 'Digital press → laminator → die-cutter → sheet/roll',
    leadTimeDays: 3,
  },
  'race-numbers': {
    id: 'race-numbers',
    name: 'Race Numbers',
    short: 'Race Numbers',
    tagline: 'Coroplast and vinyl for start lines.',
    description:
      'Club runs, crits, triathlon and MTB series. Numbers printed on 5mm coroplast or iron-on vinyl, with grommets and a variable-number merge so a whole field goes out in one file.',
    accent: '#00E0FF',
    process: 'UV print → guillotine → grommet press',
    leadTimeDays: 2,
  },
  'mtb-boards': {
    id: 'mtb-boards',
    name: 'MTB Boards',
    short: 'MTB Boards',
    tagline: 'Number plates built for the hammer.',
    description:
      'Rigid number plates for gravity racing with drill/exclusion zones enforced in the designer, so artwork never lands on a mounting hole.',
    accent: '#B6FF3C',
    process: 'UV print → CNC drill → deburr',
    leadTimeDays: 4,
  },
  stamps: {
    id: 'stamps',
    name: 'Stamps',
    short: 'Stamps',
    tagline: 'Self-inking and laser-etched rubber.',
    description:
      'Self-inking mounts from 38×14mm to 120×65mm, plus laser-etched rubber dies. Set the text once and the plate engraving follows the same artwork.',
    accent: '#A77BFF',
    process: 'Laser etch → mount assembly → ink pad',
    leadTimeDays: 3,
  },
  trophies: {
    id: 'trophies',
    name: 'Trophies',
    short: 'Trophies',
    tagline: 'Engraved plates, acrylic awards.',
    description:
      'Cup, shield and acrylic awards with a fixed engraving zone. Recipient names merge from a spreadsheet so the whole podium set matches.',
    accent: '#FFC53D',
    process: 'CNC engrave → fill → assembly',
    leadTimeDays: 5,
  },
  'laser-cut': {
    id: 'laser-cut',
    name: 'Laser Cut',
    short: 'Laser',
    tagline: 'Ply, acrylic, precision cuts.',
    description:
      'Signage, coasters and nameplates cut to your outline. Kerf-compensated paths, engraved fills and a print zone that respects the cut line.',
    accent: '#FF3D8B',
    process: 'CO₂ laser → edge polish → finish',
    leadTimeDays: 4,
  },
};

export const DIVISION_LIST: Division[] = Object.values(DIVISIONS);

export function getDivision(id: string): Division | undefined {
  return DIVISIONS[id as DivisionId];
}
