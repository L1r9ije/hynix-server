# Запуск Telegram admin-бота

Установи зависимости:

```bash
pip install -r requirements.txt
```

Перед запуском задай переменные окружения `BOT_TOKEN` и `ADMIN_CHAT_ID`.

PowerShell:

```powershell
$env:BOT_TOKEN = "ВАШ_НОВЫЙ_ТОКЕН"
$env:ADMIN_CHAT_ID = "ВАШ_TELEGRAM_CHAT_ID"
python bot_runner.py
```

Остановка — `Ctrl+C`. Не сохраняй токен в исходниках проекта.
