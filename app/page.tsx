import Link from 'next/link';
const products = [
 { name: 'Identity Security Cloud', subtitle: 'Cloud identity governance, APIs, workflows, integrations and compliance', href: '/docs/identity-security-cloud', count: '11 training courses' },
 { name: 'IdentityIQ', subtitle: 'Identity governance, reporting, roles, certifications and advanced implementation', href: '/docs/identityiq', count: '11 training courses' },
 { name: 'SailPoint Agentic Fabric', subtitle: 'Curriculum to be provided', href: '/docs/agentic-fabric', count: 'Future section' },
];
export default function Home() {
 return <main className="mx-auto max-w-5xl px-6 py-20">
  <div className="mb-12"><p className="mb-3 text-sm font-semibold text-fd-muted-foreground">IDENTITY ENGINEERING · STUDY NOTES</p>
  <h1 className="text-5xl font-bold tracking-tight">SailPoint Learning Hub</h1>
  <p className="mt-5 max-w-2xl text-lg text-fd-muted-foreground">Structured technical study notes following Identity University training courses. Choose a product to begin.</p></div>
  <div className="grid gap-5 md:grid-cols-2">{products.map(p => <Link href={p.href} key={p.href} className="rounded-xl border border-fd-border p-6 hover:bg-fd-accent">
   <h2 className="text-xl font-semibold">{p.name}</h2><p className="mt-2 text-fd-muted-foreground">{p.subtitle}</p><p className="mt-5 text-sm font-medium">{p.count} →</p>
  </Link>)}</div>
  <p className="mt-12 text-xs text-fd-muted-foreground">Unofficial study notes, not affiliated with SailPoint.</p>
 </main>;
}
