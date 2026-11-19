import type { ReactNode } from 'react';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { source } from '@/lib/source';
import { ProductNav } from '@/components/product-nav';
export default function Layout({ children }: { children: ReactNode }) {
  return <DocsLayout tree={source.pageTree} nav={{ title: 'SailPoint Learning Hub' }} sidebar={{ banner: <ProductNav /> }}>{children}</DocsLayout>;
}
