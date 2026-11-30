import { useCallback, useEffect, useRef, useState } from 'react'
import type { StreamEvent, TargetLanguage } from '../../../shared/types'

export const LANGUAGE_OPTIONS: ReadonlyArray<{ value: TargetLanguage; label: string }> = [
  { value: 'auto', label: '自动互译' },
  { value: '简体中文', label: '简体中文' },
  { value: 'English', label: 'English' },
  { value: '日本語', label: '日本語' },
  { value: '한국어', label: '한국어' },
  { value: 'Français', label: 'Français' },
  { value: 'Deutsch', label: 'Deutsch' }
]

interface TranslationState {
  resolvedLang: string
  translated: string
  streaming: boolean
  errorMsg: string
}

const EMPTY_TRANSLATION: TranslationState = {
  resolvedLang: '',
  translated: '',
  streaming: false,
  errorMsg: ''
}

function applyEvent(state: TranslationState, ev: StreamEvent): TranslationState {
  switch (ev.type) {
    case 'start': return { ...state, resolvedLang: ev.resolvedLanguage }
    case 'chunk': return { ...state, translated: state.translated + ev.delta }
    case 'done': return { ...state, streaming: false }
    case 'error': return { ...state, streaming: false, errorMsg: ev.message }
  }
}

// Renderer-local state; only the latest request can update the result.
export function useTranslation(): TranslationState & {
  runTranslation: (text: string, targetLanguage: TargetLanguage) => void
  clearTranslation: () => Promise<void>
} {
  const [state, setState] = useState(EMPTY_TRANSLATION)
  const activeRequest = useRef('')

  const runTranslation = useCallback((text: string, targetLanguage: TargetLanguage): void => {
    if (!text.trim()) {
      return
    }
    const requestId = crypto.randomUUID()
    activeRequest.current = requestId
    setState({ ...EMPTY_TRANSLATION, streaming: true })
    void window.translatorApi.startTranslate({ requestId, text, targetLanguage }).catch((error: unknown) => {
      if (activeRequest.current === requestId) {
        setState({ ...EMPTY_TRANSLATION, errorMsg: `无法启动翻译：${String(error)}` })
      }
    })
  }, [])

  useEffect(() => window.translatorApi.onStreamEvent((ev) => {
    if (ev.requestId === activeRequest.current) {
      setState((previous) => applyEvent(previous, ev))
    }
  }), [])

  // Clear the active ID before cancelling IPC so late chunks cannot restore the result.
  const clearTranslation = useCallback((): Promise<void> => {
    activeRequest.current = ''
    setState(EMPTY_TRANSLATION)
    return window.translatorApi.abortTranslate()
  }, [])

  return { ...state, runTranslation, clearTranslation }
}
