import { useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import { Button, Dialog, Input, cx } from '../../ui/kit'
import { MediaPicker } from './parts'

const T = ({ on, act, children }) => <button type="button" aria-pressed={!!on} onClick={act} className={cx('min-h-9 rounded px-2.5', on ? 'bg-gold/20 text-gold' : 'hover:bg-dusk')}>{children}</button>

export default function Editor({ value, onChange }) {
  const [media, setMedia] = useState(false), [link, setLink] = useState(null)
  const editor = useEditor({ shouldRerenderOnTransaction: true, extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, protocols: ['mailto', 'tel'] } }), Image, TableKit], content: value, editorProps: { attributes: { class: 'prose min-h-72 p-5 outline-none', 'aria-label': 'Content', role: 'textbox' } }, onUpdate: ({ editor: e }) => onChange(e.getHTML()) })
  if (!editor?.schema || editor.isDestroyed) return null
  const e = editor
  const s = { p: e.isActive('paragraph'), h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }), b: e.isActive('bold'), i: e.isActive('italic'), ul: e.isActive('bulletList'), ol: e.isActive('orderedList'), q: e.isActive('blockquote'), a: e.isActive('link'), t: e.isActive('table'), text: e.getText() }
  const run = (fn) => () => fn(editor.chain().focus()).run()
  const count = s.text.trim() ? s.text.trim().split(/\s+/).length : 0
  return (
    <div className="rounded-lg border border-line bg-ink"><div className="sticky top-0 z-10 flex flex-wrap gap-1 border-b border-line bg-ink p-2">
      <T on={s.p} act={run((c) => c.setParagraph())}>Text</T><T on={s.h2} act={run((c) => c.toggleHeading({ level: 2 }))}>Heading</T><T on={s.h3} act={run((c) => c.toggleHeading({ level: 3 }))}>Subheading</T><T on={s.b} act={run((c) => c.toggleBold())}><b>Bold</b></T><T on={s.i} act={run((c) => c.toggleItalic())}><i>Italic</i></T><T on={s.ul} act={run((c) => c.toggleBulletList())}>List</T><T on={s.ol} act={run((c) => c.toggleOrderedList())}>Numbers</T><T on={s.q} act={run((c) => c.toggleBlockquote())}>Quote</T><T on={s.a} act={() => setLink(editor.getAttributes('link').href || '')}>Link</T><T act={() => setMedia(true)}>Image</T><T on={s.t} act={run((c) => (s.t ? c.deleteTable() : c.insertTable({ rows: 3, cols: 3, withHeaderRow: true })))}>{s.t ? 'Remove table' : 'Table'}</T>{s.t && <><T act={run((c) => c.addRowAfter())}>Add row</T><T act={run((c) => c.addColumnAfter())}>Add column</T></>}<T act={run((c) => c.undo())}>Undo</T><T act={run((c) => c.redo())}>Redo</T></div>
      <EditorContent editor={editor} /><p className="border-t border-line px-5 py-2 text-haze">{count} words, about {Math.max(1, Math.ceil(count / 200))} min to read</p>
      <MediaPicker open={media} onClose={() => setMedia(false)} onPick={(src) => { editor.chain().focus().setImage({ src }).run(); setMedia(false) }} />
      <Dialog open={link != null} onClose={() => setLink(null)} title="Link"><div className="space-y-4"><Input label="Address" placeholder="https:// or /kundli" value={link || ''} onChange={(e) => setLink(e.target.value)} /><Button onClick={() => { const c = editor.chain().focus().extendMarkRange('link'); (link.trim() ? c.setLink({ href: link.trim() }) : c.unsetLink()).run(); setLink(null) }}>{link?.trim() ? 'Set link' : 'Remove link'}</Button></div></Dialog></div>
  )
}
