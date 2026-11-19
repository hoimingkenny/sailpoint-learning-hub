import type { ReactNode } from 'react';
import { RootProvider } from 'fumadocs-ui/provider/next';
import './global.css';
export const metadata = { title: 'SailPoint Learning Hub', description: 'Identity security engineering study notes' };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning><body><RootProvider>{children}</RootProvider></body></html>;
}
