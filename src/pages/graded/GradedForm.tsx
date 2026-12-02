import { useEffect, useMemo, useRef, useState } from 'react'
import SidePanel from '../../components/ui/SidePanel'
import ItemImage from '../../components/ui/ItemImage'
import { createItem, deleteItem, newId, today, updateItem } from '../../lib/data/collections'
import { deleteItemImages, imageFromUrl, uploadItemImage } from '../../lib/images'
import { GRADEURS, LANGUES, NOTES, type GradedItem, type ImageRef } from '../../lib/types'

const parseNum = (s: string) => {
  const t = s.trim().replace(/\s/g, '').replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN
}
const numStr = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

type Draft = {
  nom: string
  note: string // '' = non renseignée
  gradeur: string
  langue: string
  numero: string
  prixAchat: string
  prixMarche: string
  notes: string
  dateAjout: string
  vedette: boolean
  image: ImageRef | null
}

const fromItem = (i: GradedItem): Draft => ({
  nom: i.nom,
  note: i.note ?? '',
  gradeur: i.gradeur,
  langue: i.langue,
  numero: i.numero,
  prixAchat: numStr(i.prixAchat),
  prixMarche: numStr(i.prixMarche),
  notes: i.notes,
  dateAjout: i.dateAjout,
  vedette: !!i.vedette,
  image: i.image,
})

const EMPTY: Draft = {
  nom: '', note: '10', gradeur: 'PSA', langue: 'FR', numero: '', prixAchat: '', prixMarche: '',
  notes: '', dateAjout: today(), vedette: false, image: null,
}

function toFields(d: Draft) {
  const prixAchat = parseNum(d.prixAchat)
  const prixMarche = parseNum(d.prixMarche)
  const errors: Partial<Record<keyof Draft, string>> = {}
  if (!d.nom.trim()) errors.nom = 'Le nom est obligatoire.'
  if (!d.gradeur.trim()) errors.gradeur = 'Le gradeur est obligatoire.'
  if (prixAchat === null || Number.isNaN(prixAchat)) errors.prixAchat = 'Prix d’achat invalide.'
  if (Number.isNaN(prixMarche)) errors.prixMarche = 'Prix marché invalide (laisser vide si inconnu).'
  return {
    errors,
    fields: {
      nom: d.nom.trim(),
      note: d.note === '' ? null : d.note,
      gradeur: d.gradeur.trim(),
      langue: d.langue,
      numero: d.numero.trim(),
      prixAchat: (prixAchat as number) ?? 0,
      prixMarche: prixMarche as number | null,
      notes: d.notes,
      dateAjout: d.dateAjout,
      vedette: d.vedette,
      image: d.image,
    },
  }
}

export default function GradedForm({ uid, item, open, onClose }: {
  uid: string
  item: GradedItem | null
  open: boolean
  onClose: () => void
}) {
  const isNew = item === null
  const id = useMemo(() => item?.id ?? newId(uid, 'graded'), [item?.id, uid, open]) // eslint-disable-line
  const [draft, setDraft] = useState<Draft>(item ? fromItem(item) : EMPTY)
  const [imgBusy, setImgBusy] = useState(false)
  const [imgMsg, setImgMsg] = useState<string | null>(null)
  const [urlInput, setUrlInput] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const saveTimer = useRef<number | undefined>(undefined)
  const pendingImage = useRef<ImageRef | null>(null)

  useEffect(() => {
    if (!open) return
    setDraft(item ? fromItem(item) : { ...EMPTY, dateAjout: today() })
    setImgMsg(null)
    setUrlInput('')
    setConfirmDelete(false)
    setShowErrors(false)
    pendingImage.current = null
  }, [open, item?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const { errors, fields } = toFields(draft)
  const valid = Object.keys(errors).length === 0

  function scheduleSave(next: Draft) {
    if (isNew || !item) return
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => flush(next), 500)
  }
  function flush(d: Draft = draft) {
    window.clearTimeout(saveTimer.current)
    if (isNew || !item) return
    const { errors: errs, fields: f } = toFields(d)
    const patch: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(f)) {
      if (k in errs) continue
      const cur = (item as Record<string, unknown>)[k]
      if (JSON.stringify(v) !== JSON.stringify(cur ?? (k === 'vedette' ? false : cur))) patch[k] = v
    }
    if (Object.keys(patch).length) updateItem(uid, 'graded', item.id, patch).catch(() => {})
  }
  function set<K extends keyof Draft>(key: K, value: Draft[K], immediate = false) {
    setDraft((prev) => {
      const next = { ...prev, [key]: value }
      if (immediate) queueMicrotask(() => flush(next))
      else scheduleSave(next)
      return next
    })
  }
  function close() {
    flush()
    if (isNew && pendingImage.current) deleteItemImages(pendingImage.current).catch(() => {})
    onClose()
  }
  async function setImage(promise: Promise<ImageRef>) {
    setImgBusy(true)
    setImgMsg(null)
    try {
      const img = await promise
      const old = draft.image
      if (isNew) pendingImage.current = img
      set('image', img, true)
      if (!isNew && old) deleteItemImages(old).catch(() => {})
      if ('externalUrl' in img) setImgMsg('Ce site ne permet pas de copier l’image : le lien est conservé tel quel.')
    } catch (e) {
      setImgMsg(e instanceof Error && e.message === 'offline' ? 'Ajout d’image impossible hors ligne.' : 'Impossible d’ajouter cette image.')
    } finally {
      setImgBusy(false)
    }
  }
  function submitNew() {
    setShowErrors(true)
    if (!valid) return
    pendingImage.current = null
    createItem(uid, 'graded', { id, ...fields }).catch(() => {})
    onClose()
  }

  const err = (k: keyof Draft) => (showErrors || !isNew ? errors[k] : undefined)
  const input = 'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent'
  const lbl = 'mb-1 block text-xs font-medium text-text-2'

  return (
    <SidePanel
      open={open}
      title={isNew ? 'Ajouter une carte gradée' : draft.nom || 'Carte gradée'}
      onClose={close}
      footer={
        isNew ? (
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-accent-soft hover:text-accent">Annuler</button>
            <button type="button" onClick={submitNew} disabled={imgBusy} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40">Ajouter</button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            {confirmDelete ? (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-text-2">Supprimer définitivement ?</span>
                <button type="button" onClick={() => { deleteItem(uid, 'graded', item!).catch(() => {}); onClose() }} className="rounded-lg bg-negative px-3 py-1.5 font-medium text-white">Supprimer</button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-lg px-3 py-1.5 text-text-2 hover:bg-accent-soft hover:text-accent">Non</button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-lg px-3 py-2 text-sm font-medium text-negative hover:bg-negative/5">Supprimer</button>
            )}
            <span className="text-xs text-text-3">Enregistrement automatique</span>
          </div>
        )
      }
    >
      <div className="space-y-5">
        {/* Photo */}
        <div>
          <span className={lbl}>Photo (n° de certification visible)</span>
          <div className="flex gap-4">
            <ItemImage image={draft.image} size="full" className="h-40 w-24 shrink-0 rounded-lg border border-border" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <label className={`inline-flex w-fit cursor-pointer rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent-soft hover:text-accent ${imgBusy ? 'pointer-events-none opacity-50' : ''}`}>
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) setImage(uploadItemImage(uid, 'graded', id, f))
                }} />
                {imgBusy ? 'Envoi…' : draft.image ? 'Changer la photo' : 'Choisir une photo'}
              </label>
              <div className="flex gap-1.5">
                <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="ou coller une URL d’image" className={`${input} min-w-0 py-1.5`} aria-label="URL d’image" />
                <button type="button" disabled={!/^https?:\/\//.test(urlInput.trim()) || imgBusy} onClick={() => { setImage(imageFromUrl(uid, 'graded', id, urlInput.trim())); setUrlInput('') }} className="shrink-0 rounded-lg border border-border px-3 text-sm font-medium hover:bg-accent-soft hover:text-accent disabled:opacity-40">OK</button>
              </div>
              {draft.image && (
                <button type="button" onClick={() => { const old = draft.image; set('image', null, true); if (!isNew) deleteItemImages(old).catch(() => {}) }} className="w-fit text-xs text-text-2 underline-offset-2 hover:text-negative hover:underline">Retirer la photo</button>
              )}
            </div>
          </div>
          {imgMsg && <p className="mt-2 text-xs text-warning">{imgMsg}</p>}
        </div>

        <div>
          <label className={lbl} htmlFor="g-nom">Nom de la carte</label>
          <input id="g-nom" className={input} value={draft.nom} onChange={(e) => set('nom', e.target.value)} placeholder="ex. Dracaufeu V — s9 103" />
          {err('nom') && <p className="mt-1 text-xs text-negative">{err('nom')}</p>}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={lbl} htmlFor="g-note">Note</label>
            <select id="g-note" className={input} value={draft.note} onChange={(e) => set('note', e.target.value, true)}>
              {NOTES.map((n) => <option key={n}>{n}</option>)}
              <option value="">Non renseignée</option>
              {draft.note && !NOTES.includes(draft.note as never) && <option>{draft.note}</option>}
            </select>
          </div>
          <div>
            <label className={lbl} htmlFor="g-gradeur">Gradeur</label>
            <input id="g-gradeur" list="g-gradeurs" className={input} value={draft.gradeur} onChange={(e) => set('gradeur', e.target.value)} />
            <datalist id="g-gradeurs">{GRADEURS.map((g) => <option key={g} value={g} />)}</datalist>
            {err('gradeur') && <p className="mt-1 text-xs text-negative">{err('gradeur')}</p>}
          </div>
          <div>
            <label className={lbl} htmlFor="g-langue">Langue</label>
            <select id="g-langue" className={input} value={draft.langue} onChange={(e) => set('langue', e.target.value, true)}>
              {LANGUES.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className={lbl} htmlFor="g-num">N° de certification</label>
          <input id="g-num" inputMode="numeric" className={input} value={draft.numero} onChange={(e) => set('numero', e.target.value)} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl} htmlFor="g-pa">Prix d’achat (€)</label>
            <input id="g-pa" inputMode="decimal" className={input} value={draft.prixAchat} onChange={(e) => set('prixAchat', e.target.value)} />
            {err('prixAchat') && <p className="mt-1 text-xs text-negative">{err('prixAchat')}</p>}
          </div>
          <div>
            <label className={lbl} htmlFor="g-pm">Prix marché (€)</label>
            <input id="g-pm" inputMode="decimal" placeholder="Inconnu" className={input} value={draft.prixMarche} onChange={(e) => set('prixMarche', e.target.value)} />
            {err('prixMarche') && <p className="mt-1 text-xs text-negative">{err('prixMarche')}</p>}
            {!isNew && item?.prixMarcheMaj && (
              <p className="mt-1 text-xs text-text-3">Mis à jour le {new Date(item.prixMarcheMaj).toLocaleDateString('fr-FR')}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl} htmlFor="g-date">Date d’ajout</label>
            <input id="g-date" type="date" className={input} value={draft.dateAjout} onChange={(e) => e.target.value && set('dateAjout', e.target.value, true)} />
          </div>
          <label className="mt-5 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={draft.vedette} onChange={(e) => set('vedette', e.target.checked, true)} />
            Mettre en avant sur le dashboard
          </label>
        </div>

        <div>
          <label className={lbl} htmlFor="g-notes">Notes</label>
          <textarea id="g-notes" rows={3} className={input} value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
        </div>
      </div>
    </SidePanel>
  )
}
