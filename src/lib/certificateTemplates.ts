export type CertificateCategory =
  | 'Classic Christian'
  | 'Modern Minimalist'
  | 'Royal Gold'
  | 'Nature and Inspirational'
  | 'Christian Spiritual';

export type LayoutArchetype =
  | 'centered-classic'
  | 'arch-sanctuary'
  | 'ribbon-banner'
  | 'editorial-left'
  | 'side-pillar'
  | 'top-band'
  | 'dual-panel'
  | 'corner-filigree'
  | 'medallion-crest'
  | 'horizon-band';

export type MotifType =
  | 'double-ornate'
  | 'greek-key'
  | 'laurel-crest'
  | 'minimal-rule'
  | 'corner-brackets'
  | 'navy-frame'
  | 'royal-diamond'
  | 'sunrise-hills'
  | 'olive-branch'
  | 'botanical-vine'
  | 'mountain-ridge'
  | 'water-ripples'
  | 'cross-rays'
  | 'open-bible'
  | 'dove-wings'
  | 'sanctuary-arch'
  | 'star-burst'
  | 'geometric-grid';

export interface CertificateTemplateConfig {
  id: number;
  name: string;
  category: CertificateCategory;
  layout: LayoutArchetype;
  motif: MotifType;
  bg: string;
  surface: string;
  primary: string;
  accent: string;
  text: string;
  muted: string;
  borderStyle: 'double' | 'single' | 'dashed' | 'inset' | 'thick-thin' | 'none';
  sealStyle: 'rosette' | 'diamond' | 'circle' | 'shield' | 'minimal' | 'cross-seal';
  darkTheme: boolean;
  fontStyle: 'serif' | 'classic-caps' | 'editorial-italic' | 'modern-clean';
}

const classicSpecs: Array<[string, LayoutArchetype, MotifType, string, string, string, string, CertificateTemplateConfig['borderStyle'], CertificateTemplateConfig['sealStyle']]> = [
  ['Heritage Gold Parchment', 'centered-classic', 'double-ornate', '#FCF8EE', '#0F2342', '#B58A3A', '#22262E', 'double', 'rosette'],
  ['Cathedral Double Border', 'arch-sanctuary', 'sanctuary-arch', '#FFFFFF', '#162C4E', '#A87C30', '#1D222B', 'thick-thin', 'shield'],
  ['Scripture Scroll Ivory', 'ribbon-banner', 'laurel-crest', '#FAF6EC', '#2C3A4F', '#9E7328', '#25211B', 'inset', 'rosette'],
  ['Epistle Corner Filigree', 'corner-filigree', 'double-ornate', '#FDFBF6', '#183052', '#C09644', '#1F242D', 'double', 'circle'],
  ['Hymnal Classic Serif', 'centered-classic', 'greek-key', '#F8F4EA', '#242C3D', '#8F6A29', '#1E1D1A', 'thick-thin', 'shield'],
  ['Chapel Pillar Frame', 'side-pillar', 'cross-rays', '#FFFFFF', '#13284A', '#B88D3E', '#1D232E', 'single', 'cross-seal'],
  ['Psalms Crest Medallion', 'medallion-crest', 'laurel-crest', '#FBF8F1', '#1D3354', '#AA8136', '#21252C', 'double', 'rosette'],
  ['Covenant Border Classic', 'top-band', 'double-ornate', '#FFFFFF', '#0E213D', '#B68A39', '#1B2029', 'inset', 'diamond'],
  ['Grace Heritage Seal', 'centered-classic', 'open-bible', '#F9F5EB', '#293549', '#9B722A', '#23201B', 'dashed', 'circle'],
  ['Sanctuary Ribbon Crest', 'ribbon-banner', 'sanctuary-arch', '#FCFBF7', '#152B4C', '#B48838', '#1F232B', 'thick-thin', 'shield'],
];

const modernSpecs: Array<[string, LayoutArchetype, MotifType, string, string, string, string, CertificateTemplateConfig['borderStyle'], CertificateTemplateConfig['sealStyle']]> = [
  ['Clean Studio Alabaster', 'editorial-left', 'minimal-rule', '#FFFFFF', '#0F2342', '#B58A3A', '#111827', 'single', 'minimal'],
  ['Swiss Grid Precision', 'dual-panel', 'geometric-grid', '#FFFFFF', '#142642', '#8D7242', '#171C24', 'single', 'minimal'],
  ['Gallery Hairline White', 'centered-classic', 'corner-brackets', '#FCFCFB', '#1F2937', '#B39252', '#111827', 'single', 'circle'],
  ['Monograph Asymmetric', 'editorial-left', 'minimal-rule', '#FAF9F6', '#0F2342', '#64748B', '#18181B', 'none', 'minimal'],
  ['Architectural Navy Edge', 'side-pillar', 'minimal-rule', '#FFFFFF', '#0F2342', '#B58A3A', '#17202E', 'none', 'diamond'],
  ['Fine Rule Horizon', 'horizon-band', 'minimal-rule', '#FFFFFF', '#1E3454', '#9B7B3F', '#1A202C', 'single', 'minimal'],
  ['Quiet Minimalist Crest', 'medallion-crest', 'corner-brackets', '#F8F7F4', '#162844', '#A6874A', '#1C1F26', 'single', 'circle'],
  ['Pure Serif Offset', 'top-band', 'minimal-rule', '#FFFFFF', '#0F2342', '#C29D54', '#151B26', 'none', 'minimal'],
  ['Nordic Parchment Line', 'editorial-left', 'geometric-grid', '#F7F5F0', '#233044', '#8A6F3E', '#1F242D', 'single', 'diamond'],
  ['Atelier Clean Frame', 'corner-filigree', 'corner-brackets', '#FFFFFF', '#122645', '#9C7C3B', '#181F2A', 'inset', 'minimal'],
];

const royalSpecs: Array<[string, LayoutArchetype, MotifType, string, string, string, string, CertificateTemplateConfig['borderStyle'], CertificateTemplateConfig['sealStyle']]> = [
  ['Imperial Navy & Gold', 'centered-classic', 'royal-diamond', '#0F2342', '#D4AE60', '#F1D899', '#FBF7EE', 'double', 'rosette'],
  ['Sovereign Crown Arch', 'arch-sanctuary', 'royal-diamond', '#0B1B34', '#CFA653', '#EBD08A', '#F9F5EC', 'thick-thin', 'shield'],
  ['Regal Ribbon Midnight', 'ribbon-banner', 'navy-frame', '#FFFFFF', '#0F2342', '#B58A3A', '#172235', 'double', 'rosette'],
  ['Palace Crest Medallion', 'medallion-crest', 'laurel-crest', '#102546', '#D7B367', '#F2DAA0', '#FAF7F0', 'inset', 'rosette'],
  ['Gilded Pillar Royal', 'side-pillar', 'navy-frame', '#0D1F3C', '#D1A956', '#EAD090', '#FAF6ED', 'single', 'diamond'],
  ['Royal Seal Treasury', 'corner-filigree', 'royal-diamond', '#FAF7F0', '#0B1C37', '#B38735', '#152033', 'thick-thin', 'shield'],
  ['Majestic Top Band', 'top-band', 'greek-key', '#0F2342', '#E0BE74', '#C49945', '#F9F6EE', 'double', 'circle'],
  ['Diadem Split Panel', 'dual-panel', 'navy-frame', '#F9F6EE', '#0F2342', '#C29642', '#172030', 'double', 'diamond'],
  ['Crown Laurel Prestige', 'centered-classic', 'laurel-crest', '#13284A', '#DCBA6F', '#B68C3B', '#FBF8F1', 'thick-thin', 'rosette'],
  ['Royal Horizon Gold', 'horizon-band', 'royal-diamond', '#0A1930', '#D9B66A', '#F0D79A', '#FCF9F3', 'inset', 'shield'],
];

const natureSpecs: Array<[string, LayoutArchetype, MotifType, string, string, string, string, CertificateTemplateConfig['borderStyle'], CertificateTemplateConfig['sealStyle']]> = [
  ['Morning Sunrise Hills', 'horizon-band', 'sunrise-hills', '#FCF8F0', '#23415F', '#C58D38', '#22272D', 'single', 'circle'],
  ['Olive Branch Peace', 'centered-classic', 'olive-branch', '#FAF9F4', '#264438', '#A6833C', '#1F2622', 'inset', 'rosette'],
  ['Botanical Vine Grace', 'corner-filigree', 'botanical-vine', '#FCFBF7', '#2E4A3E', '#B38D42', '#202621', 'single', 'circle'],
  ['Quiet Mountain Ridge', 'top-band', 'mountain-ridge', '#F7F8F9', '#1D3552', '#B58A3A', '#1B222C', 'single', 'diamond'],
  ['Still Waters Reflection', 'horizon-band', 'water-ripples', '#F5F9FA', '#1E4658', '#A98A49', '#1B252B', 'inset', 'circle'],
  ['Cedar & Gold Arch', 'arch-sanctuary', 'olive-branch', '#FAF7F0', '#2E4639', '#AE8236', '#23241F', 'double', 'shield'],
  ['Meadow Dawn Editorial', 'editorial-left', 'sunrise-hills', '#FDF9F2', '#2A435B', '#BA8735', '#212529', 'single', 'minimal'],
  ['Garden Wreath Laurel', 'medallion-crest', 'botanical-vine', '#FAF8F3', '#324A3E', '#A8843F', '#202521', 'single', 'rosette'],
  ['Summit Faith Pillar', 'side-pillar', 'mountain-ridge', '#FBF9F5', '#1F3650', '#B3893E', '#1E242C', 'single', 'shield'],
  ['Living Waters Ribbon', 'ribbon-banner', 'water-ripples', '#F7FAFB', '#1C3E54', '#9E8242', '#1C242B', 'inset', 'circle'],
];

const spiritualSpecs: Array<[string, LayoutArchetype, MotifType, string, string, string, string, CertificateTemplateConfig['borderStyle'], CertificateTemplateConfig['sealStyle']]> = [
  ['Radiant Cross Light', 'centered-classic', 'cross-rays', '#FDFBF7', '#0F2342', '#C09440', '#1D232E', 'double', 'cross-seal'],
  ['Open Scripture Word', 'top-band', 'open-bible', '#FAF6EE', '#182F50', '#AC8031', '#22211C', 'thick-thin', 'shield'],
  ['Heavenly Light Arch', 'arch-sanctuary', 'cross-rays', '#FFFFFF', '#122746', '#BE9342', '#1D222B', 'double', 'cross-seal'],
  ['Dove of Peace Crest', 'medallion-crest', 'dove-wings', '#FAF9F5', '#1F3A56', '#B28C43', '#1E242C', 'inset', 'circle'],
  ['Star of Hope Navy', 'centered-classic', 'star-burst', '#102443', '#D9B568', '#F2DAA0', '#FAF7F0', 'double', 'cross-seal'],
  ['Worship Light Horizon', 'horizon-band', 'star-burst', '#FCF8F0', '#1A3154', '#BE913C', '#20242C', 'single', 'diamond'],
  ['Grace Covenant Pillar', 'side-pillar', 'open-bible', '#FFFFFF', '#112543', '#B18434', '#1E222B', 'single', 'cross-seal'],
  ['Eternal Faith Ribbon', 'ribbon-banner', 'cross-rays', '#FBF7EE', '#182E4E', '#B48836', '#21201C', 'thick-thin', 'rosette'],
  ['Spirit Wings Editorial', 'editorial-left', 'dove-wings', '#FDFCFA', '#1C3554', '#AD8841', '#1D232A', 'single', 'cross-seal'],
  ['Sanctuary Glory Panel', 'dual-panel', 'star-burst', '#F9F5EC', '#0F2342', '#BC913D', '#1B212C', 'double', 'shield'],
];

function buildTemplates(): CertificateTemplateConfig[] {
  const result: CertificateTemplateConfig[] = [];
  let id = 1;

  const pushGroup = (
    category: CertificateCategory,
    specs: typeof classicSpecs,
    fontStyle: CertificateTemplateConfig['fontStyle'],
    isRoyal = false,
  ) => {
    for (const [name, layout, motif, bg, primary, accent, text, borderStyle, sealStyle] of specs) {
      const darkTheme = isRoyal && (bg.startsWith('#0') || bg.startsWith('#1'));
      const muted = darkTheme ? '#D6CBB3' : '#5C6470';
      const surface = darkTheme ? '#162F54' : bg === '#FFFFFF' ? '#FBF9F5' : '#FFFFFF';
      result.push({
        id: id++,
        name,
        category,
        layout,
        motif,
        bg,
        surface,
        primary,
        accent,
        text,
        muted,
        borderStyle,
        sealStyle,
        darkTheme,
        fontStyle,
      });
    }
  };

  pushGroup('Classic Christian', classicSpecs, 'serif');
  pushGroup('Modern Minimalist', modernSpecs, 'modern-clean');
  pushGroup('Royal Gold', royalSpecs, 'classic-caps', true);
  pushGroup('Nature and Inspirational', natureSpecs, 'editorial-italic');
  pushGroup('Christian Spiritual', spiritualSpecs, 'serif');

  return result;
}

export const CERTIFICATE_TEMPLATES: CertificateTemplateConfig[] = buildTemplates();

export const CERTIFICATE_CATEGORIES: CertificateCategory[] = [
  'Classic Christian',
  'Modern Minimalist',
  'Royal Gold',
  'Nature and Inspirational',
  'Christian Spiritual',
];

export function getTemplateById(id: number): CertificateTemplateConfig {
  return CERTIFICATE_TEMPLATES.find((t) => t.id === id) || CERTIFICATE_TEMPLATES[0];
}
