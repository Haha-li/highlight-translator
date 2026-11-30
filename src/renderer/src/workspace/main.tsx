import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { TargetLanguage } from '../../../shared/types'
import { LANGUAGE_OPTIONS, useTranslation } from '../translate/useTranslation'
import { useTheme } from '../styles/useTheme'
import '../styles/common.css'
import './workspace.css'

const ICONS = {
  arrow: 'M4 12h15m-5-5 5 5-5 5',
  layout: 'M3.5 6a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM12 5v14',
  settings: 'm10 3-.5 2.5-2 .9L5 5.6 3 9l1.8 1.7v2.6L3 15l2 3.4 2.5-.8 2 .9.5 2.5h4l.5-2.5 2-.9 2.5.8 2-3.4-1.8-1.7v-2.6L21 9l-2-3.4-2.5.8-2-.9L14 3zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  clear: 'm7 7 10 10M17 7 7 17',
  copy: 'M8 10a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2zM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
  retry: 'M20 8a8 8 0 1 0 .1 8M20 4v5h-5',
  language: 'M3 6h11M8.5 3v3m-3 4c1.4 2.2 3.5 4.2 6.4 5.8M12.7 6c-1.4 4.4-4.4 8-9.7 11M13 21l4-9 4 9m-6.5-3h5'
}

function Icon({ name }: { name: keyof typeof ICONS }): React.JSX.Element {
  return <svg className="ws-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
}

function useModelName(): string {
  const [modelName, setModelName] = useState('')
  useEffect(() => {
    let acceptInitial = true
    const unsubscribe = window.translatorApi.onConfigUpdated((config) => {
      acceptInitial = false
      setModelName(config.model)
    })
    void window.translatorApi.getConfig().then((config) => {
      if (acceptInitial) {
        setModelName(config.model)
      }
    }).catch((error: unknown) => console.error('无法读取当前模型：', error))
    return () => {
      acceptInitial = false
      unsubscribe()
    }
  }, [])
  return modelName
}

interface WorkspaceToolbarProps {
  modelName: string
  target: TargetLanguage
  resolvedLang: string
  stacked: boolean
  onTargetChange: (target: TargetLanguage) => void
  onToggleLayout: () => void
  onOpenSettings: () => void
}

function WorkspaceToolbar(props: WorkspaceToolbarProps): React.JSX.Element {
  return (
    <header className="ws-toolbar">
      <div className="ws-lang-bar">
        <span>自动检测</span>
        <Icon name="arrow" />
        <select aria-label="目标语言" value={props.target}
          onChange={(event) => props.onTargetChange(event.target.value as TargetLanguage)}>
          {LANGUAGE_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
        {props.resolvedLang && <span className="ws-target-badge">{props.resolvedLang}</span>}
      </div>
      <div className="ws-tools">
        {props.modelName && <span className="ws-model" title={props.modelName}>
          <span className="ws-dot" aria-hidden="true" /><span>{props.modelName}</span>
        </span>}
        <button type="button" className="ws-button ws-layout" title="切换左右或上下布局"
          aria-label="上下布局" aria-pressed={props.stacked} onClick={props.onToggleLayout}>
          <Icon name="layout" />
        </button>
        <button type="button" className="ws-button" onClick={props.onOpenSettings}>
          <Icon name="settings" />设置
        </button>
      </div>
    </header>
  )
}

type OutputProps = Pick<ReturnType<typeof useTranslation>, 'translated' | 'streaming' | 'errorMsg'>

function TranslationOutput({ translated, streaming, errorMsg }: OutputProps): React.JSX.Element {
  if (errorMsg) {
    return <p className="error-box" role="alert">{errorMsg}</p>
  }
  if (!translated && !streaming) {
    return <div className="ws-empty"><span><Icon name="language" /></span>译文会实时显示在这里</div>
  }
  return <>{translated}{streaming && <span className="ws-caret" aria-hidden="true" />}</>
}

function formatStatus(result: ReturnType<typeof useTranslation>, actionError: string): string {
  if (actionError) return actionError
  if (result.streaming) return '正在输出译文'
  if (result.errorMsg) return '翻译失败'
  if (result.translated) return `已译为 ${result.resolvedLang}`
  return '等待输入'
}

function WorkspaceApp(): React.JSX.Element {
  useTheme()
  const modelName = useModelName()
  const [source, setSource] = useState('')
  const [target, setTarget] = useState<TargetLanguage>('auto')
  const [layout, setLayout] = useState<'side' | 'stack'>('side')
  const [copied, setCopied] = useState(false)
  const [actionError, setActionError] = useState('')
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout>>()
  const actionId = useRef(0)
  const translation = useTranslation()
  const { translated, resolvedLang, streaming, errorMsg, runTranslation, clearTranslation } = translation
  const hasSource = !!source.trim()

  // All handlers run in this renderer; an older IPC completion must not replace newer feedback.
  const invalidateFeedback = useCallback((): number => {
    clearTimeout(copyTimer.current)
    actionId.current += 1
    return actionId.current
  }, [])

  useEffect(() => () => { invalidateFeedback() }, [invalidateFeedback])

  function resetFeedback(): number {
    setCopied(false)
    setActionError('')
    return invalidateFeedback()
  }

  function triggerTranslate(next: TargetLanguage): void {
    if (!hasSource) return
    resetFeedback()
    runTranslation(source, next)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.nativeEvent.isComposing || !event.ctrlKey || event.key !== 'Enter') return
    event.preventDefault()
    if (!event.repeat) triggerTranslate(target)
  }

  async function clearSource(): Promise<void> {
    const id = resetFeedback()
    setSource('')
    sourceRef.current?.focus()
    try {
      await clearTranslation()
    } catch (error) {
      if (id === actionId.current) setActionError(`无法取消翻译：${String(error)}`)
    }
  }

  async function copyResult(): Promise<void> {
    const id = resetFeedback()
    try {
      await window.translatorApi.copyText(translated)
      if (id !== actionId.current) return
      setCopied(true)
      copyTimer.current = setTimeout(() => setCopied(false), 1400)
    } catch (error) {
      if (id === actionId.current) setActionError(`复制失败：${String(error)}`)
    }
  }

  async function openSettings(): Promise<void> {
    const id = resetFeedback()
    try {
      await window.translatorApi.openSettings()
    } catch (error) {
      if (id === actionId.current) setActionError(`无法打开设置：${String(error)}`)
    }
  }

  return (
    <main className="workspace" data-layout={layout}>
      <header className="ws-intro">
        <h1>手动翻译</h1>
        <p>直接输入或粘贴，实时查看译文。</p>
      </header>
      <form className="ws-form" onSubmit={(event) => { event.preventDefault(); triggerTranslate(target) }}>
        <WorkspaceToolbar modelName={modelName} target={target} resolvedLang={resolvedLang} stacked={layout === 'stack'}
          onTargetChange={(next) => { setTarget(next); triggerTranslate(next) }}
          onToggleLayout={() => setLayout((mode) => mode === 'side' ? 'stack' : 'side')}
          onOpenSettings={() => void openSettings()} />
        <div className="ws-canvas">
          <section className="ws-pane ws-source" aria-labelledby="ws-source-label">
            <header className="ws-pane-head">
              <label id="ws-source-label" className="ws-label" htmlFor="ws-source-text"><span aria-hidden="true">01</span>原文</label>
              {source && <button type="button" className="ws-button" onClick={() => void clearSource()}><Icon name="clear" />清空</button>}
            </header>
            <textarea id="ws-source-text" className="ws-text" ref={sourceRef} autoFocus spellCheck={false}
              placeholder="在这里输入或粘贴要翻译的文字…" value={source}
              onChange={(event) => setSource(event.target.value)} onKeyDown={handleKeyDown} />
            <footer className="ws-pane-foot">
              <span>{[...source].length} 字符</span>
              <button type="submit" className="ws-button ws-primary" disabled={!hasSource}>翻译<kbd>Ctrl+↵</kbd></button>
            </footer>
          </section>
          <section className="ws-pane ws-translation" aria-labelledby="ws-result-label">
            <header className="ws-pane-head">
              <h2 id="ws-result-label" className="ws-label"><span aria-hidden="true">02</span>译文</h2>
              {streaming && <span className="ws-stream" aria-hidden="true"><span className="ws-dot" />翻译中…</span>}
            </header>
            <div className="ws-result" tabIndex={0} aria-label="译文内容" aria-busy={streaming}>
              <TranslationOutput translated={translated} streaming={streaming} errorMsg={errorMsg} />
            </div>
            <footer className="ws-pane-foot">
              <span className="ws-status" role="status" data-error={!!actionError}>{formatStatus(translation, actionError)}</span>
              <div className="ws-tools">
                <button type="button" className="ws-button" disabled={!hasSource || streaming}
                  onClick={() => triggerTranslate(target)}><Icon name="retry" />重试</button>
                <button type="button" className="ws-button ws-copy" data-copied={copied} disabled={streaming || !translated || !!errorMsg}
                  onClick={() => void copyResult()}><Icon name="copy" />{copied ? '已复制 ✓' : '复制译文'}</button>
              </div>
            </footer>
          </section>
        </div>
      </form>
    </main>
  )
}

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<WorkspaceApp />)
}
