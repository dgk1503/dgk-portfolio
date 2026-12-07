import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'dgk — Independent by design', description: 'Selected digital work by dgk. A journey through Open Cafe, Vault, and VSync.' };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
