@echo off
set CSC_IDENTITY_AUTO_DISCOVERY=false
set WIN_CSC_LINK=
set ELECTRON_BUILDER_CACHE=%LOCALAPPDATA%\electron-builder\Cache
npm run dist:win
