import { useEffect, useMemo, useRef, useState } from 'react'
import SidePanel from '../../components/ui/SidePanel'
import Stepper from '../../components/ui/Stepper'
import ItemImage from '../../components/ui/ItemImage'
import { createItem, deleteItem, newId, today, updateItem } from '../../lib/data/collections'
import { deleteItemImages, imageFromUrl, uploadItemImage } from '../../lib/images'
import { LANGUES, SEALED_TYPES, type ImageRef, type SealedItem } from '../../lib/types'

const parseNum = (s: string) => {
  const t = s.trim().replace(/\s/g, '').replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN
}
const numStr = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

type Draft = {
  nom: string
  type: string
  langue: string
  prixAchat: string
  prixMarche: string
  stock: number
  notes: string
  dateAjout: string
  revente: boolean
  qteRevente: number
  image: ImageRef | null
}

const fromItem = (i: SealedItem): Draft => ({
  nom: i.nom,
  type: i.type,
  langue: i.langue,
  prixAchat: numStr(i.prixAchat),
  prixMarche: numStr(i.prixMarche),
  stock: i.stock,
  notes: i.notes,
  dateAjout: i.dateAjout,
  revente: i.revente,
  qteRevente: i.qteRevente,
  image: i.image,
})

const EMPTY: Draft = {
  nom: '', type: 'ETB', langue: 'FR', prixAchat: '', prixMarche: '', stock: 1, notes: '',
  dateAjout: today(), revente: false, qteRevente: 0, image: null,
}

/** Convertit le brouillon en champs enregistrables (null si invalide). */
function toFields(d: Draft) {
  const prixAchat = parseNum(d.prixAchat)
  const prixMarche = parseNum(d.prixMarche)
  const errors: Partial<Record<keyof Draft, string>> = {}
  if (!d.nom.trim()) errors.nom = 'Le nom est obligatoire.'
  if (prixAchat === null || Number.isNaN(prixAchat)) errors.prixAchat = 'Prix d’achat invalide.'
  if (Number.isNaN(prixMarche)) errors.prixMarche = 'Prix marché invalide (laisser vide si inconnu).'
  const qteRevente = d.revente ? Math.min(d.qteRevente, d.stock) : 0
  return {
    errors,
    fields: {
      nom: d.nom.trim(),
      type: d.type,
      langue: d.langue,
      prixAchat: (prixAchat as number) ?? 0,
      prixMarche: prixMarche as number | null,
      stock: d.stock,
      notes: d.notes,
      dateAjout: d.dateAjout,
      revente: d.revente,
      qteRevente,
      image: d.image,
    },
  }
}

export default function SealedForm({ uid, item, open, onClose }: {
  uid: string
  /** null = création */
  item: SealedItem | null
  open: boolean
  onClose: () => void
}) {
  const isNew = item === null
  const id = useMemo(() => item?.id ?? newId(uid, 'sealed'), [item?.id, uid, open]) // eslint-disable-line
  const [draft, setDraft] = useState<Draft>(item ? fromItem(item) : EMPTY)
  const [imgBusy, setImgBusy] = useState(false)
  const [imgMsg, setImgMsg] = useState<string | null>(null)
  const [urlInput, setUrlInput] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const saveTimer = useRef<number | undefined>(undefined)
  const pendingImage = useRef<ImageRef | null>(null) // image envoyée pendant une création non validée

  // Réinitialise à l'ouverture.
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

  // Édition : enregistrement automatique (après une courte pause de saisie).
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
      if (k in errs) continue // champ invalide : on n'enregistre pas
      if (JSON.stringify(v) !== JSON.stringify((item as Record<string, unknown>)[k])) patch[k] = v
    }
    if (Object.keys(patch).length) updateItem(uid, 'sealed', item.id, patch).catch(() => {})
  }

  function set<K extends keyof Draft>(key: K, value: Draft[K], immediate = false) {
    setDraft((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'stock' && next.qteRevente > next.stock) next.qteRevente = next.stock
      if (key === 'revente' && value === true && next.qteRevente === 0) next.qteRevente = Math.min(1, next.stock)
      if (immediate) queueMicrotask(() => flush(next))
      else scheduleSave(next)
      return next
    })
  }

  function close() {
    flush()
    // Création abandonnée : on supprime l'image déjà envoyée.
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

  async function submitNew() {
    setShowErrors(true)
    if (!valid) return
    pendingImage.current = null
    createItem(uid, 'sealed', { id, ...fields }).catch(() => {})
    onClose()
  }

  const err = (k: keyof Draft) => showErrors || !isNew ? errors[k] : undefined
  const input = 'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent'
  const lbl = 'mb-1 block text-xs font-medium text-text-2'

  return (
    <SidePanel
      open={open}
      title={isNew ? 'Ajouter un scellé' : draft.nom || 'Scellé'}
      onClose={close}
      footer={
        isNew ? (
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-accent-soft hover:text-accent">
              Annuler
            </button>
            <button type="button" onClick={submitNew} disabled={imgBusy} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
              Ajouter
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            {confirmDelete ? (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-text-2">Supprimer définitivement ?</span>
                <button type="button" onClick={() => { deleteItem(uid, 'sealed', item!).catch(() => {}); onClose() }} className="rounded-lg bg-negative px-3 py-1.5 font-medium text-white">
                  Supprimer
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-lg px-3 py-1.5 text-text-2 hover:bg-accent-soft hover:text-accent">
                  Non
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-lg px-3 py-2 text-sm font-medium text-negative hover:bg-negative/5">
                Supprimer
              </button>
            )}
            <span className="text-xs text-text-3">Enregistrement automatique</span>
          </div>
        )
      }
    >
      <div className="space-y-5">
        {/* Image */}
        <div>
          <span className={lbl}>Image</span>
          <div className="flex gap-4">
            <ItemImage image={draft.image} size="full" className="size-28 shrink-0 rounded-lg border border-border" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <label className={`inline-flex w-fit cursor-pointer rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent-soft hover:text-accent ${imgBusy ? 'pointer-events-none opacity-50' : ''}`}>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) setImage(uploadItemImage(uid, 'sealed', id, f))
                  }}
                />
                {imgBusy ? 'Envoi…' : draft.image ? 'Changer l’image' : 'Choisir une image'}
              </label>
              <div className="flex gap-1.5">
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="ou coller une URL d’image"
                  className={`${input} min-w-0 py-1.5`}
                  aria-label="URL d’image"
                />
                <button
                  type="button"
                  disabled={!/^https?:\/\//.test(urlInput.trim()) || imgBusy}
                  onClick={() => { setImage(imageFromUrl(uid, 'sealed', id, urlInput.trim())); setUrlInput('') }}
                  className="shrink-0 rounded-lg border border-border px-3 text-sm font-medium hover:bg-accent-soft hover:text-accent disabled:opacity-40"
                >
                  OK
                </button>
              </div>
              {draft.image && (
                <button
                  type="button"
                  onClick={() => { const old = draft.image; set('image', null, true); if (!isNew) deleteItemImages(old).catch(() => {}) }}
                  className="w-fit text-xs text-text-2 underline-offset-2 hover:text-negative hover:underline"
                >
                  Retirer l’image
                </button>
              )}
            </div>
          </div>
          {imgMsg && <p className="mt-2 text-xs text-warning">{imgMsg}</p>}
        </div>

        {/* Nom */}
        <div>
          <label className={lbl} htmlFor="f-nom">Nom</label>
          <input id="f-nom" className={input} value={draft.nom} onChange={(e) => set('nom', e.target.value)} />
          {err('nom') && <p className="mt-1 text-xs text-negative">{err('nom')}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl} htmlFor="f-type">Type</label>
            <select id="f-type" className={input} value={draft.type} onChange={(e) => set('type', e.target.value, true)}>
              {SEALED_TYPES.map((t) => <option key={t}>{t}</option>)}
              {!SEALED_TYPES.includes(draft.type as never) && <option>{draft.type}</option>}
            </select>
          </div>
          <div>
            <label className={lbl} htmlFor="f-langue">Langue</label>
            <select id="f-langue" className={input} value={draft.langue} onChange={(e) => set('langue', e.target.value, true)}>
              {LANGUES.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl} htmlFor="f-pa">Prix d’achat unitaire (€)</label>
            <input id="f-pa" inputMode="decimal" className={input} value={draft.prixAchat} onChange={(e) => set('prixAchat', e.target.value)} />
            {err('prixAchat') && <p className="mt-1 text-xs text-negative">{err('prixAchat')}</p>}
          </div>
          <div>
            <label className={lbl} htmlFor="f-pm">Prix marché unitaire (€)</label>
            <input id="f-pm" inputMode="decimal" placeholder="Inconnu" className={input} value={draft.prixMarche} onChange={(e) => set('prixMarche', e.target.value)} />
            {err('prixMarche') && <p className="mt-1 text-xs text-negative">{err('prixMarche')}</p>}
            {!isNew && item?.prixMarcheMaj && (
              <p className="mt-1 text-xs text-text-3">Mis à jour le {new Date(item.prixMarcheMaj).toLocaleDateString('fr-FR')}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className={lbl}>Quantité en stock</span>
            <Stepper size="md" label="Stock" value={draft.stock} onChange={(v) => set('stock', v, true)} />
          </div>
          <div>
            <label className={lbl} htmlFor="f-date">Date d’ajout</label>
            <input id="f-date" type="date" className={input} value={draft.dateAjout} onChange={(e) => e.target.value && set('dateAjout', e.target.value, true)} />
          </div>
        </div>

        {/* Revente */}
        <div className="rounded-lg border border-border p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={draft.revente} onChange={(e) => set('revente', e.target.checked, true)} />
            Marquer pour revente
          </label>
          {draft.revente && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-text-2">Quantité à vendre (max. {draft.stock})</span>
              <Stepper size="md" label="Quantité à vendre" value={draft.qteRevente} max={draft.stock} onChange={(v) => set('qteRevente', v, true)} />
            </div>
          )}
        </div>

        <div>
          <label className={lbl} htmlFor="f-notes">Notes</label>
          <textarea id="f-notes" rows={3} className={input} value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
        </div>
      </div>
    </SidePanel>
  )
}
