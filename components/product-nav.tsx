'use client';
import { useRouter, usePathname } from 'next/navigation';
const products = [
  { value: 'identity-security-cloud', label: 'Identity Security Cloud' },
  { value: 'identityiq', label: 'IdentityIQ' },
  { value: 'agentic-fabric', label: 'SailPoint Agentic Fabric' },
];
export function ProductNav() {
  const router = useRouter();
  const pathname = usePathname();
  const selected = products.find(p => pathname.includes('/' + p.value))?.value ?? 'identity-security-cloud';
  return <label className="flex flex-col gap-2 text-sm">
    <span className="font-semibold">Product</span>
    <select aria-label="Select SailPoint product" value={selected} onChange={e => router.push('/docs/' + e.target.value)}
      className="w-full rounded-md border border-fd-border bg-fd-background px-3 py-2 text-fd-foreground">
      {products.map(p => <option value={p.value} key={p.value}>{p.label}</option>)}
    </select>
  </label>;
}
