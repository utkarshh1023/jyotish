/* eslint-disable react-refresh/only-export-components */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api, get, message } from '../../lib/api'
import { Button, Dialog, Empty, Input, Load, cx } from '../../ui/kit'

export const useAdmin = (path, params, options) => useQuery({ queryKey: ['admin', path, params], queryFn: () => get(`/admin/${path}`, params), placeholderData: (p) => p, ...options })

/** Runs a change, says what happened, and refreshes every admin list. */
export function useAct(fn, done, after) {
  const cache = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: (r) => { if (done) toast.success(done); cache.invalidateQueries({ queryKey: ['admin'] }); cache.invalidateQueries({ queryKey: ['public'] }); cache.invalidateQueries({ queryKey: ['site'] }); after?.(r) }, onError: (e) => toast.error(message(e)) })
}

export const Title = ({ children, action }) => <div className="mb-8 flex flex-wrap items-center justify-between gap-4"><h1 className="!text-[2.6rem]">{children}</h1>{action}</div>

export function Table({ rows, columns, onOpen, empty }) {
  if (!rows.length) return <div className="panel"><Empty title={empty || 'Nothing here yet'} /></div>
  return (
    <div className="panel overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b border-line bg-dusk/40 text-haze">{columns.map(([h]) => <th key={h} className="px-5 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={r.id ?? i} className={cx('border-b border-line last:border-0', onOpen && 'cursor-pointer hover:bg-violet/12')} onClick={onOpen && (() => onOpen(r))}>{columns.map(([h, cell], c) => <td key={h} className="px-5 py-4 align-top">{c === 0 && onOpen ? <button type="button" className="link text-left">{cell(r)}</button> : cell(r)}</td>)}</tr>)}</tbody></table></div>
  )
}

/** Server-side search, filters and pages. Filters: [[param, label, options | 'date']] */
export function Listing({ path, columns, onOpen, filters = [], search, empty, fixed }) {
  const [f, setF] = useState({}), [page, setPage] = useState(0), [text, setText] = useState('')
  const params = { ...fixed, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '')), page }
  const q = useAdmin(path, params)
  const set = (k, v) => { setF({ ...f, [k]: v }); setPage(0) }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        {search && <form className="flex gap-2" role="search" onSubmit={(e) => { e.preventDefault(); set('q', text.trim()) }}><input className="field w-64" aria-label="Search" placeholder={search} value={text} onChange={(e) => setText(e.target.value)} /><Button kind="line" type="submit">Search</Button></form>}
        {filters.map(([k, label, options]) => options === 'date' ? <label key={k}><span className="block text-[.95rem] text-haze">{label}</span><input type="date" className="field" value={f[k] || ''} onChange={(e) => set(k, e.target.value)} /></label>
          : <label key={k}><span className="block text-[.95rem] text-haze">{label}</span><select className="field" value={f[k] || ''} onChange={(e) => set(k, e.target.value)}><option value="">All</option>{options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o.toLowerCase().replaceAll('_', ' ')]; return <option key={v} value={v}>{t}</option> })}</select></label>)}
      </div>
      <Load q={q}>{(d) => <><Table rows={d.items} columns={columns} onOpen={onOpen} empty={empty} /><div className="mt-3 flex items-center justify-between text-haze"><span>{d.total} in total</span>{d.total > d.size && <span className="flex items-center gap-3"><Button size="sm" kind="line" disabled={!page} onClick={() => setPage(page - 1)}>Previous</Button>Page {page + 1} of {Math.ceil(d.total / d.size)}<Button size="sm" kind="line" disabled={(page + 1) * d.size >= d.total} onClick={() => setPage(page + 1)}>Next</Button></span>}</div></>}</Load>
    </>
  )
}

export async function uploadFile(file, folder = '') {
  const body = new FormData()
  body.append('file', file)
  body.append('folder', folder)
  return (await api.post('/admin/media', body, { headers: { 'Content-Type': 'multipart/form-data' } })).data
}

export function MediaPicker({ open, onClose, onPick }) {
  const q = useAdmin('media', { size: 60 }, { enabled: open })
  const up = useAct((f) => uploadFile(f), 'Uploaded', (r) => onPick(r.url))
  return <Dialog wide open={open} onClose={onClose} title="Choose an image"><UploadButton busy={up.isPending} onFile={(f) => up.mutate(f)} /><Load q={q}>{(d) => <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-5">{d.items.filter((m) => m.mime.startsWith('image/')).map((m) => <button key={m.id} type="button" onClick={() => onPick(m.url)} className="overflow-hidden rounded border border-line hover:border-gold"><img src={`${m.url}?size=small`} alt={m.altText || m.name} className="aspect-square w-full object-cover" /></button>)}</div>}</Load></Dialog>
}

export function UploadButton({ onFile, busy, accept = 'image/png,image/jpeg' }) {
  return <label className={cx('btn btn-main', busy && 'opacity-60')}>{busy ? 'Uploading…' : 'Upload a file'}<input type="file" className="sr-only" accept={accept} disabled={busy} onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 5e6) toast.error('Files can be up to 5 MB'); else onFile(f) }} /></label>
}

export function ImageField({ label, value, onChange }) {
  const [open, setOpen] = useState(false)
  return <div><Input label={label} value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="Image address, or choose one" /><div className="mt-2 flex items-center gap-3">{value && <img src={value} alt="" className="h-14 rounded" />}<Button size="sm" kind="line" onClick={() => setOpen(true)}>Choose from library</Button></div><MediaPicker open={open} onClose={() => setOpen(false)} onPick={(u) => { onChange(u); setOpen(false) }} /></div>
}

/** ISO instant to and from the browser's datetime-local control. */
export const toLocal = (iso) => (iso ? new Date(Date.parse(iso) - new Date(iso).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '')
export const fromLocal = (v) => (v ? new Date(v).toISOString() : null)
