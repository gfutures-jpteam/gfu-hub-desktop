const { app, BrowserWindow, shell, dialog, Menu, Tray, nativeImage } = require('electron')
const { autoUpdater } = require('electron-updater')
const path = require('path')
const fs = require('fs')

// ─────────────────────────────────────────────────────────────
// 설정
// ─────────────────────────────────────────────────────────────

// ⚠️ Vercel 배포 후 실제 URL로 변경하세요
const APP_URL = 'https://gfu-hub.vercel.app'

// 개발 모드 여부
const isDev = process.argv.includes('--dev') || !app.isPackaged

// ─────────────────────────────────────────────────────────────
// 단일 인스턴스 보장 (앱이 이미 실행 중이면 창만 올림)
// ─────────────────────────────────────────────────────────────
const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
  app.quit()
}

let mainWindow = null
let splashWindow = null
let tray = null

// ─────────────────────────────────────────────────────────────
// 스플래시 창 (앱 로딩 중 표시)
// ─────────────────────────────────────────────────────────────
function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 400,
    height: 280,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    center: true,
    skipTaskbar: true,
    webPreferences: {
      contextIsolation: true,
    },
  })

  splashWindow.loadFile(path.join(__dirname, 'splash.html'))
}

// ─────────────────────────────────────────────────────────────
// 메인 창
// ─────────────────────────────────────────────────────────────
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'GFU Hub',
    show: false, // 로딩 완료 후 표시
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // 웹 보안 유지
      webSecurity: true,
    },
  })

  // 아이콘 설정 (파일이 있을 때만)
  const iconPath = path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.icns')
  if (fs.existsSync(iconPath)) {
    mainWindow.setIcon(nativeImage.createFromPath(iconPath))
  }

  // URL 로드
  if (isDev) {
    // 개발 모드: 로컬 Next.js 서버 또는 실제 URL
    mainWindow.loadURL(APP_URL)
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadURL(APP_URL)
  }

  // 페이지 로드 완료 시 스플래시 닫고 메인 창 표시
  mainWindow.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close()
        splashWindow = null
      }
      mainWindow.show()
      mainWindow.focus()
    }, 500)
  })

  // 로드 실패 처리
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close()
      splashWindow = null
    }

    const errorHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center;
            height: 100vh; margin: 0;
            background: #f9fafb; color: #374151;
          }
          h2 { font-size: 20px; margin-bottom: 8px; }
          p { color: #6b7280; font-size: 14px; margin-bottom: 24px; }
          button {
            padding: 10px 24px; background: #3b82f6; color: white;
            border: none; border-radius: 8px; font-size: 14px;
            cursor: pointer;
          }
          button:hover { background: #2563eb; }
        </style>
      </head>
      <body>
        <h2>연결할 수 없습니다</h2>
        <p>인터넷 연결을 확인하거나 잠시 후 다시 시도해주세요.</p>
        <button onclick="window.location.reload()">다시 시도</button>
      </body>
      </html>
    `
    mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorHtml)}`)
    mainWindow.show()
  })

  // 링크 처리: Google 인증 팝업은 새 창으로, 나머지 외부 링크는 브라우저로
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    // 앱 내부 URL
    if (url.startsWith(APP_URL)) {
      return { action: 'allow' }
    }
    // Google / Firebase 인증 팝업 → Electron 새 창으로 열기
    if (
      url.includes('accounts.google.com') ||
      url.includes('firebaseapp.com/__/auth') ||
      url.includes('googleapis.com')
    ) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 500,
          height: 640,
          modal: true,
          parent: mainWindow,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
          },
        },
      }
    }
    // 그 외 외부 URL은 기본 브라우저로
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // 창 닫기 처리 (Mac: 독에서 완전 종료 대신 숨김)
  mainWindow.on('close', (event) => {
    if (process.platform === 'darwin' && !app.isQuitting) {
      event.preventDefault()
      mainWindow.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// ─────────────────────────────────────────────────────────────
// 시스템 트레이 (Windows 우하단 / Mac 상단바)
// ─────────────────────────────────────────────────────────────
function createTray() {
  const iconCandidates =
    process.platform === 'darwin'
      ? [
          path.join(__dirname, 'build', 'icon.icns'),
          path.join(__dirname, 'build', 'logo.png'),
        ]
      : [
          path.join(__dirname, 'build', 'icon.ico'),
          path.join(__dirname, 'build', 'logo.png'),
        ]

  let trayIcon = nativeImage.createEmpty()
  for (const p of iconCandidates) {
    if (fs.existsSync(p)) {
      const loaded = nativeImage.createFromPath(p)
      if (!loaded.isEmpty()) {
        trayIcon = loaded
        break
      }
    }
  }

  if (!trayIcon.isEmpty()) {
    trayIcon = trayIcon.resize({ width: 16, height: 16 })
  }

  tray = new Tray(trayIcon)
  tray.setToolTip('GFU Hub')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'GFU Hub 열기',
      click: () => {
        if (mainWindow) {
          mainWindow.show()
          mainWindow.focus()
        } else {
          createMainWindow()
        }
      },
    },
    { type: 'separator' },
    {
      label: '업데이트 확인',
      click: () => {
        checkForUpdatesManually()
      },
    },
    { type: 'separator' },
    {
      label: '종료',
      click: () => {
        app.isQuitting = true
        app.quit()
      },
    },
  ])

  tray.setContextMenu(contextMenu)

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.focus()
      } else {
        mainWindow.show()
        mainWindow.focus()
      }
    }
  })
}

// ─────────────────────────────────────────────────────────────
// 자동 업데이트
// ─────────────────────────────────────────────────────────────
let manualUpdateCheck = false

function checkForUpdatesManually() {
  manualUpdateCheck = true
  autoUpdater.checkForUpdates().catch((err) => {
    manualUpdateCheck = false
    dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: '업데이트 확인 실패',
      message: '업데이트 서버에 연결할 수 없습니다.',
      detail: err?.message || '',
      buttons: ['확인'],
    }).catch(() => {})
  })
}

function setupAutoUpdater() {
  // 개발 모드에서는 자동 업데이트 비활성화
  if (isDev) return

  autoUpdater.autoDownload = true        // 백그라운드 자동 다운로드
  autoUpdater.autoInstallOnAppQuit = true // 종료 시 자동 설치

  // 업데이트 서버 확인 (앱 시작 5초 후)
  setTimeout(() => {
    autoUpdater.checkForUpdates().catch((err) => {
      console.log('업데이트 확인 실패:', err?.message)
    })
  }, 5000)

  // 새 버전 발견 → 백그라운드 다운로드 시작
  autoUpdater.on('update-available', (info) => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '업데이트 알림',
      message: `새 버전 v${info.version}이 있습니다.`,
      detail: '백그라운드에서 다운로드합니다. 완료되면 알려드릴게요.',
      buttons: ['확인'],
      icon: path.join(__dirname, 'build', 'icon.ico'),
    }).catch(() => {})
  })

  // 이미 최신 버전
  autoUpdater.on('update-not-available', (info) => {
    // 자동 체크(앱 시작 시)는 조용히 처리, 수동 체크 시에만 알림
    if (manualUpdateCheck) {
      manualUpdateCheck = false
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: '최신 버전',
        message: `현재 최신 버전입니다 (v${info.version}).`,
        buttons: ['확인'],
      }).catch(() => {})
    }
  })

  // 다운로드 진행률
  autoUpdater.on('download-progress', (progress) => {
    if (mainWindow) {
      mainWindow.setProgressBar(progress.percent / 100)
      mainWindow.setTitle(`GFU Hub - 업데이트 다운로드 중 ${Math.round(progress.percent)}%`)
    }
  })

  // 다운로드 완료 → 재시작 유도
  autoUpdater.on('update-downloaded', (info) => {
    if (mainWindow) {
      mainWindow.setProgressBar(-1)
      mainWindow.setTitle('GFU Hub')
    }

    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '업데이트 준비 완료',
      message: `v${info.version} 업데이트가 준비되었습니다.`,
      detail: '지금 재시작하면 업데이트가 적용됩니다.',
      buttons: ['지금 재시작', '나중에'],
      defaultId: 0,
      cancelId: 1,
    }).then(({ response }) => {
      if (response === 0) {
        app.isQuitting = true
        autoUpdater.quitAndInstall()
      }
    }).catch(() => {})
  })

  // 에러
  autoUpdater.on('error', (err) => {
    console.error('업데이트 오류:', err?.message)
  })
}

// ─────────────────────────────────────────────────────────────
// 앱 메뉴
// ─────────────────────────────────────────────────────────────
function buildAppMenu() {
  const template = [
    ...(process.platform === 'darwin'
      ? [{
          label: 'GFU Hub',
          submenu: [
            { role: 'about', label: 'GFU Hub 정보' },
            { type: 'separator' },
            { role: 'hide', label: '숨기기' },
            { role: 'hideOthers', label: '다른 앱 숨기기' },
            { type: 'separator' },
            {
              label: '종료',
              accelerator: 'Cmd+Q',
              click: () => {
                app.isQuitting = true
                app.quit()
              },
            },
          ],
        }]
      : []),
    {
      label: '보기',
      submenu: [
        { role: 'reload', label: '새로고침' },
        { role: 'forceReload', label: '강제 새로고침' },
        { type: 'separator' },
        { role: 'resetZoom', label: '기본 크기' },
        { role: 'zoomIn', label: '확대' },
        { role: 'zoomOut', label: '축소' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '전체화면' },
      ],
    },
    {
      label: '도움말',
      submenu: [
        {
          label: '업데이트 확인',
          click: () => {
            if (app.isPackaged) {
              checkForUpdatesManually()
            } else {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                message: '개발 모드에서는 업데이트를 확인할 수 없습니다.',
                buttons: ['확인'],
              })
            }
          },
        },
        {
          label: `버전 ${app.getVersion()}`,
          enabled: false,
        },
      ],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// ─────────────────────────────────────────────────────────────
// 앱 이벤트
// ─────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  buildAppMenu()
  createSplashWindow()
  createMainWindow()
  createTray()
  setupAutoUpdater()
})

// 두 번째 인스턴스 실행 시 첫 번째 창을 앞으로
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
})

// Mac: 독 아이콘 클릭
app.on('activate', () => {
  if (mainWindow) {
    mainWindow.show()
    mainWindow.focus()
  } else {
    createMainWindow()
  }
})

// Windows/Linux: 모든 창 닫히면 종료
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  app.isQuitting = true
})
