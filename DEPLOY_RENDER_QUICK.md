# 🚀 Развертывание на Render.com (5 минут)

## 1. Создай GitHub репозиторий

1. Перейди на https://github.com/new
2. Название: `hynix-telegram-bot`
3. Опиши описание по желанию
4. Создай репозиторий

## 2. Загрузи файлы

Загрузи эти файлы в созданный репозиторий:
- `telegram_bot.py`
- `bot_runner.py`
- `requirements.txt`
- `Procfile`

## 3. Создай сервис на Render

1. Перейди на https://dashboard.render.com/
2. Нажми "New +" -> "Web Service"
3. Подключи GitHub репозиторий
4. Введи имя: `hynix-telegram-bot`

## 4. Настрой сервис

**Build & Deploy:**
- Environment: `Python 3`
- Build Command: `pip install -r requirements.txt`
- Start Command: `python bot_runner.py`

**Environment Variables:**
- `BOT_TOKEN`: `YOUR_BOT_TOKEN`
- `ADMIN_CHAT_ID`: `YOUR_ADMIN_CHAT_ID`

5. Нажми "Create Web Service"

## 5. Проверка

1. Жди 2-3 минуты пока развернется
2. Открой "Logs" на Render.com
3. Дождись сообщения "Hynix Telegram Bot запущен!"
4. Проверь Telegram бота

## ✅ Готово!

Бот теперь работает 24/7!