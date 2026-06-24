import { Search } from 'lucide-react'
export function SearchInput({ value, onChange, placeholder = 'Search records…' }) { return <label className="relative block max-w-sm"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" size={17}/><input className="input pl-10" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}/></label> }
