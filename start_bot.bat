@echo off
setlocal
if not defined BOT_TOKEN (
  echo Set BOT_TOKEN before starting the bot.
  exit /b 1
)
if not defined ADMIN_CHAT_ID (
  echo Set ADMIN_CHAT_ID before starting the bot.
  exit /b 1
)
cd /d "%~dp0"
python bot_runner.py
