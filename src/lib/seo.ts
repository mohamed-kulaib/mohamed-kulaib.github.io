export const SITE_URL = 'https://mohamed-kulaib.github.io';

export function absolute(path: string) {
  return new URL(path, SITE_URL).toString();
}

export interface PersonJsonld {
  '@context': 'https://schema.org';
  '@type': 'Person';
  '@id'?: string;
  mainEntityOfPage?: string;
  image?: string;
  sameAs?: string[];
  name: string;
  alternateName?: string[];
  jobTitle?: string;
  affiliation?: { '@type': 'Organization'; name: string }[];
  memberOf?: { '@type': 'Organization'; name: string }[];
  address?: { '@type': 'PostalAddress'; addressLocality: string; addressCountry: string };
  identifier?: { '@type': 'PropertyValue'; name: string; value: string | number };
  description?: string;
  url?: string;
}

export function personSchema(person: {
  fullName: string;
  commonName: string;
  altNames?: string[];
  role: string;
  party: string;
  district: string;
  governorates?: string;
}): PersonJsonld {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': SITE_URL + '/#person',
    name: person.commonName,
    mainEntityOfPage: SITE_URL + '/sira/',
    image: absolute('/images/mohamed-kulaib-portrait.jpg'),
    sameAs: ['https://www.facebook.com/MohamedKolieb10'],
    alternateName: [...new Set([person.fullName, ...(person.altNames ?? []), 'محمد يحيي كليب', 'محمد كليب'])],
    jobTitle: person.role,
    affiliation: [{ '@type': 'Organization', name: person.party }],
    memberOf: [{ '@type': 'Organization', name: 'مجلس النواب المصري' }],
    address: {
      '@type': 'PostalAddress',
      addressLocality: person.governorates ?? 'الجيزة',
      addressCountry: 'EG',
    },
    description: `عضو مجلس النواب عن ${person.district} عن ${person.party}`,
    url: SITE_URL,
  };
}
