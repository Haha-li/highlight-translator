import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { TargetLanguage } from '../../../shared/types'
import { LANGUAGE_OPTIONS, useTranslation } from '../translate/useTranslation'
import { useTheme } from '../styles/useTheme'
import '../styles/common.css'
import './workspace.css'

function WorkspaceApp(): React.JSX.Element {
  useTheme()
  const [source, setSource] = useState('')
  const [target, setTarget] = useState<TargetLanguage>('auto')
  const [actionStatus, setActionStatus] = useState('')
  const { translated, resolvedLang, streaming, errorMsg, runTranslation } = useTranslation()

  function submit(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setActionStatus('')
    runTranslation(source, target)
  }

  async function copyResult(): Promise<void> {
    try {
      await window.translatorApi.copyText(translated)
      setActionStatus('已复制译文')
    } catch (error) {
      setActionStatus(`复制失败：${String(error)}`)
    }
  }

  async function openSettings(): Promise<void> {
    try {
      await window.translatorApi.openSettings()
    } catch (error) {
      setActionStatus(`无法打开设置：${String(error)}`)
    }
  }

  return (
    <main className="workspace">
      <header className="workspace-header">
        <h1>手动翻译</h1>
        <button type="button" className="action-btn" onClick={() => void openSettings()}>设置</button>
      </header>
      <form className="workspace-grid" onSubmit={submit}>
        <section className="workspace-pane">
          <label className="workspace-label" htmlFor="workspace-source">原文</label>
          <textarea
            id="workspace-source"
            className="workspace-text"
            placeholder="在这里输入或粘贴要翻译的文字"
            autoFocus
            value={source}
            onChange={(event) => setSource(event.target.value)}
          />
          <div className="workspace-actions">
            <label htmlFor="workspace-language">译为</label>
            <select id="workspace-language" className="lang-select" value={target}
              onChange={(event) => setTarget(event.target.value as TargetLanguage)}>
              {LANGUAGE_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <button type="submit" className="primary-btn" disabled={!source.trim()}>翻译</button>
          </div>
        </section>
        <section className="workspace-pane" aria-labelledby="workspace-result-label">
          <h2 id="workspace-result-label" className="workspace-label">译文</h2>
          <div className="workspace-output result-area" aria-busy={streaming}>
            {errorMsg && <p className="error-box" role="alert">{errorMsg}</p>}
            {!errorMsg && !translated && !streaming && <p className="workspace-hint">译文会显示在这里</p>}
            {!errorMsg && translated}
            {streaming && <span aria-hidden="true" className="cursor-blink" />}
          </div>
          <div className="workspace-actions">
            <span className="workspace-hint" role="status">{streaming ? '翻译中…' : actionStatus || resolvedLang}</span>
            <button type="button" className="action-btn" disabled={streaming || !translated || !!errorMsg}
              onClick={() => void copyResult()}>复制译文</button>
          </div>
        </section>
      </form>
    </main>
  )
}

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<WorkspaceApp />)
}
