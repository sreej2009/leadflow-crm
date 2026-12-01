import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react'
import { api } from '../../api/client'
import type { ApiError } from '../../api/client'
import type { ImportResult } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { Modal } from '../Modal'

const HEADER = 'name,company,email,phone,source,expectedDealValue,stage,owner,lostReason'

/** A small, valid example file. Owner column is optional (defaults to you; only admins may name others). */
function templateCsv(ownerEmail: string) {
  return [
    HEADER,
    `Priya Sharma,Northwind Traders,priya.sharma@example.com,+91 98765 43210,Website,250000,New,${ownerEmail},`,
    `"Arjun Mehta","Mehta & Sons, Pvt Ltd",arjun@example.com,,Referral,180000,Contacted,,`,
    `Kavya Iyer,Bluewave Retail,kavya@example.com,,Cold Call,90000,Lost,,Chose a competitor`,
  ].join('\r\n') + '\r\n'
}

/**
 * CSV import. The server validates every row with the same rules as the Add Lead form, imports the
 * valid ones and reports each rejected row with its line number. Nothing is partially imported.
 */
export function ImportLeadsModal({ open, onClose, onImported }: {
  open: boolean
  onClose: () => void
  onImported: (result: ImportResult) => void
}) {
  const { user, isAdmin } = useAuth()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (open) { setFile(null); setError(null); setResult(null); setBusy(false) }
  }, [open])

  function pick(f: File | undefined) {
    setError(null)
    if (!f) return
    if (!f.name.toLowerCase().endsWith('.csv')) { setError('Choose a .csv file.'); return }
    if (f.size > 2 * 1024 * 1024) { setError('The file is larger than 2 MB.'); return }
    setFile(f)
  }

  async function submit() {
    if (result) { onClose(); return }
    if (!file) { setError('Choose a CSV file to import.'); return }
    setBusy(true)
    setError(null)
    try {
      const r = await api.importLeads(file)
      setResult(r)
      onImported(r)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  function downloadTemplate() {
    const blob = new Blob(['﻿' + templateCsv(user?.email ?? '')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'leadflow-import-template.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <Modal
      open={open}
      title="Import leads"
      description={result ? 'Import finished.' : 'Upload a CSV file. Each row is checked before it is imported.'}
      onClose={onClose}
      onSubmit={submit}
      footer={result ? (
        <>
          <button type="button" className="btn" onClick={() => { setResult(null); setFile(null) }}>Import another file</button>
          <button type="submit" className="btn btn-primary">Done</button>
        </>
      ) : (
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !file}>
            {busy ? <span className="spinner" aria-hidden /> : <Upload size={15} />} {busy ? 'Importing…' : 'Import leads'}
          </button>
        </>
      )}
    >
      {error && <div className="alert" role="alert"><AlertCircle size={16} />{error}</div>}

      {result ? (
        <div className="import-result" aria-live="polite">
          <div className="import-stats">
            <div className="import-stat ok"><CheckCircle2 size={18} aria-hidden /><strong>{result.imported}</strong><span>imported</span></div>
            <div className={`import-stat ${result.failed ? 'bad' : ''}`}><XCircle size={18} aria-hidden /><strong>{result.failed}</strong><span>failed</span></div>
            <div className="import-stat"><FileSpreadsheet size={18} aria-hidden /><strong>{result.totalRows}</strong><span>rows in file</span></div>
          </div>
          {result.errors.length > 0 && (
            <>
              <h3 className="import-errors-title">Rows not imported</h3>
              <ul className="import-errors">
                {result.errors.map((e) => (
                  <li key={e.row}><span className="num">Row {e.row}</span>{e.message}</li>
                ))}
              </ul>
              <p className="hint">Fix these rows and import them again; rows already imported will be reported as duplicates.</p>
            </>
          )}
        </div>
      ) : (
        <>
          <label
            className={`dropzone${dragging ? ' over' : ''}${file ? ' has-file' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]) }}
          >
            <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
            <FileSpreadsheet size={26} aria-hidden />
            {file ? (
              <span><strong>{file.name}</strong><small>{(file.size / 1024).toFixed(1)} KB · click to choose a different file</small></span>
            ) : (
              <span><strong>Drop a CSV file here or click to browse</strong><small>Up to 2,000 rows · 2 MB</small></span>
            )}
          </label>
          <div className="import-help">
            <p><strong>Columns:</strong> <code>{HEADER}</code></p>
            <ul>
              <li>Required: name, company, email, source, expectedDealValue.</li>
              <li>Source: Website, Referral, Cold Call, Other. Stage (optional, default New): New, Contacted, Qualified, Proposal Sent, Won, Lost.</li>
              <li>Won needs a value above 0; Lost needs a lostReason. Duplicate emails are rejected.</li>
              <li>Owner (email or name): {isAdmin ? 'any team member; blank means you.' : 'leave blank or use your own — reps can only import their own leads.'}</li>
            </ul>
            <button type="button" className="btn btn-sm" onClick={downloadTemplate}><Download size={14} /> Download template</button>
          </div>
        </>
      )}
    </Modal>
  )
}
