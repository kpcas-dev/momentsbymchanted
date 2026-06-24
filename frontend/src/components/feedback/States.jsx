import { Inbox, TriangleAlert } from 'lucide-react'
export function EmptyState({ title, description }) { return <div className="surface flex flex-col items-center p-12 text-center"><Inbox className="text-gold" size={30}/><h3 className="mt-4 font-medium text-cream">{title}</h3><p className="mt-1 text-sm text-stone-400">{description}</p></div> }
export function ErrorState({ message }) { return <div className="surface flex items-center gap-3 border-red-900/60 p-5 text-red-200"><TriangleAlert/><span>{message}</span></div> }
