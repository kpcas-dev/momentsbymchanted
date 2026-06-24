import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Minus, Plus, Save, Warehouse } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { FormInput, FormSelect } from '../../../components/forms/FormFields'
import { ErrorState } from '../../../components/feedback/States'
import { api } from '../../../lib/api'

const emptyLine = () => ({ inventory_item_id: '', quantity_required: 1 })
export function PackageRecipesPage() {
  const [packageId, setPackageId] = useState('')
  const [lines, setLines] = useState([emptyLine()])
  const packages = useQuery({ queryKey: ['packages'], queryFn: () => api.get('/packages') })
  const inventory = useQuery({ queryKey: ['inventory'], queryFn: () => api.get('/inventory') })
  const recipe = useQuery({ queryKey: ['package-recipe', packageId], queryFn: () => api.get(`/packages/${packageId}/inventory-requirements`), enabled: Boolean(packageId) })
  const save = useMutation({ mutationFn: () => api.put(`/packages/${packageId}/inventory-requirements`, { requirements: lines.filter((line) => line.inventory_item_id).map((line) => ({ ...line, quantity_required: Number(line.quantity_required) })) }) })
  useEffect(() => { if (recipe.data) setLines(recipe.data.data.length ? recipe.data.data.map((item) => ({ inventory_item_id: item.inventory_item_id, quantity_required: item.quantity_required })) : [emptyLine()]) }, [recipe.data])
  const items = inventory.data?.data?.filter((item) => item.is_active !== false) ?? []
  return <><PageHeader title="Package Inventory Recipes" description="Define exactly which supplies one package consumes when a customer checks out."/>
    {packages.error || inventory.error || recipe.error ? <ErrorState message={(packages.error || inventory.error || recipe.error).message}/> : <section className="surface max-w-3xl p-6"><div className="flex gap-3"><Warehouse className="shrink-0 text-gold"/><div><h2 className="font-medium text-cream">Stock-out formula</h2><p className="mt-1 text-sm text-stone-400">Each item below is deducted automatically from inventory for every completed sale of this package.</p></div></div><div className="mt-6"><FormSelect label="Package" value={packageId} onChange={(event) => setPackageId(event.target.value)}><option value="">Select a package</option>{(packages.data?.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</FormSelect></div>{packageId && <div className="mt-6 space-y-3">{lines.map((line, index) => <div key={index} className="grid gap-3 rounded-xl border border-stone-800 p-3 sm:grid-cols-[1fr_10rem_auto]"><FormSelect label={index === 0 ? 'Inventory item' : ' '} value={line.inventory_item_id} onChange={(event) => setLines(lines.map((current, currentIndex) => currentIndex === index ? { ...current, inventory_item_id: event.target.value } : current))}><option value="">Select item</option>{items.map((item) => <option value={item.id} key={item.id}>{item.item_name} ({item.quantity} {item.unit} available)</option>)}</FormSelect><FormInput label={index === 0 ? 'Quantity per sale' : ' '} type="number" min="0.01" step="0.01" value={line.quantity_required} onChange={(event) => setLines(lines.map((current, currentIndex) => currentIndex === index ? { ...current, quantity_required: event.target.value } : current))}/><button className="self-end rounded-xl p-3 text-stone-400 hover:bg-red-950 hover:text-red-300" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, currentIndex) => currentIndex !== index))}><Minus size={18}/></button></div>)}<div className="flex flex-wrap gap-3"><button className="btn-secondary" onClick={() => setLines([...lines, emptyLine()])}><Plus size={17}/>Add supply</button><button className="btn-primary" onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? 'Saving…' : <><Save size={17}/>Save recipe</>}</button></div>{save.error && <p className="text-sm text-red-300">{save.error.message}</p>}{save.isSuccess && <p className="text-sm text-emerald-300">Recipe saved. This package will now deduct these supplies on checkout.</p>}</div>}</section>}</>
}
