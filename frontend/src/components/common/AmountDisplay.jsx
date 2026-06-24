export const amount = (value) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(value ?? 0))
export function AmountDisplay({ value, className = '' }) { return <span className={className}>{amount(value)}</span> }
