import { Plus } from 'lucide-react'

export default function FaqList({ items }) {
  return <div className="max-w-3xl">{items.map((f) => <details key={f.q} className="group border-b border-line"><summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 font-display text-2xl transition-colors hover:text-gold [&::-webkit-details-marker]:hidden">{f.q}<Plus className="size-6 shrink-0 text-gold transition-transform duration-300 group-open:rotate-45" aria-hidden /></summary><p className="pb-7 text-lg text-haze">{f.a}</p></details>)}</div>
}
