import { describe, expect, it, vi } from 'vitest'
import { WindowManager } from '../src/main/windows'

vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events')
  class BrowserWindow extends EventEmitter {
    public webContents = { send: vi.fn() }
    private destroyed = false
    private focused = false

    public isDestroyed(): boolean { return this.destroyed }
    public isFocused(): boolean { return this.focused }
    public loadFile(): Promise<void> { return Promise.resolve() }
    public show(): void { this.focus() }
    public focus(): void { this.focused = true }
    public destroy(): void {
      this.destroyed = true
      this.focused = false
      this.emit('closed')
    }
  }
  return { BrowserWindow }
})

describe('手动翻译主窗口', () => {
  it('复用打开的主窗口，关闭后允许重新打开', () => {
    const windows = new WindowManager({ onPopupClose: vi.fn(), onWorkspaceClose: vi.fn() })
    const first = windows.openWorkspace()
    expect(windows.openWorkspace()).toBe(first)
    expect(windows.isWorkspaceFocused()).toBe(true)
    expect(windows.isWorkspaceSender(first.webContents)).toBe(true)

    first.destroy()
    expect(windows.isWorkspaceFocused()).toBe(false)
    expect(windows.openWorkspace()).not.toBe(first)
  })

  it('关闭主窗口只取消手动翻译，不影响划词翻译', () => {
    const onPopupClose = vi.fn()
    const onWorkspaceClose = vi.fn()
    const windows = new WindowManager({ onPopupClose, onWorkspaceClose })
    windows.openWorkspace().destroy()

    expect(onWorkspaceClose).toHaveBeenCalledTimes(1)
    expect(onPopupClose).not.toHaveBeenCalled()
  })
})
