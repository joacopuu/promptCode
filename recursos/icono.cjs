// Convierte icono.html en icono.png: npx electron recursos/icono.cjs
const { app, BrowserWindow } = require('electron')
const { writeFileSync } = require('node:fs')
const path = require('node:path')
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.whenReady().then(async () => {
  const v = new BrowserWindow({ width: 256, height: 256, useContentSize: true, frame: false, transparent: true, show: false, webPreferences: { offscreen: true } })
  await v.loadFile(path.join(__dirname, 'icono.html'))
  await new Promise((r) => setTimeout(r, 400))
  writeFileSync(path.join(__dirname, 'icono.png'), (await v.webContents.capturePage()).toPNG())
  app.quit()
})
