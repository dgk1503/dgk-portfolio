export type Project = {
  name: string;
  category: string;
  image: string;
  thumb: string;
  url: string;
  host: string;
  description: string;
  note: string;
  accent: string;
};

export const projects: Project[] = [
  {
    name: 'Open Cafe',
    category: 'Hospitality · Web experience',
    image: '/projects/open-cafe.webp',
    thumb: '/projects/open-cafe-sm.webp',
    url: 'https://open-cafe.vercel.app/',
    host: 'open-cafe.vercel.app',
    description: 'A digital space for the everyday ritual of coffee. Warm photography, expressive typography, and a story that unfolds as you scroll.',
    note: 'An invitation to slow down.',
    accent: '#ff8a47',
  },
  {
    name: 'Vault',
    category: 'Culture · Digital museum',
    image: '/projects/vault.webp',
    thumb: '/projects/vault-sm.webp',
    url: 'https://vault-museum.vercel.app/',
    host: 'vault-museum.vercel.app',
    description: 'A digital museum of singular artifacts. Three halls form a continuous journey through the collection, with quiet typography and a considered sense of space.',
    note: 'A collection with room to breathe.',
    accent: '#e6d49a',
  },
  {
    name: 'VSync',
    category: 'Education · Live application',
    image: '/projects/vsync.webp',
    thumb: '/projects/vsync-sm.webp',
    url: 'https://v-sync-minimallabs.vercel.app/',
    host: 'v-sync-minimallabs.vercel.app',
    description: 'A minimal, lightweight, open-source academic companion for VIT-AP students. A live application with a dedicated website introducing the experience.',
    note: 'Built for the everyday.',
    accent: '#8f7dff',
  },
];
