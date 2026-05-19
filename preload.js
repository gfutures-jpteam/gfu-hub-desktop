const { contextBridge, ipcRenderer } = require('electron')

// 웹 앱에서 사용할 수 있는 안전한 Electron API 노출
contextBridge.exposeInMainWorld('electronAPI', {
  // 앱 버전 정보
  getVersion: () => process.env.npm_package_version || 'unknown',

  // 플랫폼 정보 (UI 조건부 렌더링용)
  platform: process.platform,

  // 외부 URL 브라우저로 열기 (필요 시)
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
})
