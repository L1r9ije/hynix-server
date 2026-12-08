# 🚀 Самый простой способ - Render.com

Render.com - это бесплатный хостинг с поддержкой Python ботов 24/7

## Шаг 1: Регистрация

1. Перейди на https://render.com/
2. Зарегистрируйся через GitHub
3. Выбери бесплатный план

## Шаг 2: Создание репозитория на GitHub

1. Создай новый репозиторий на GitHub
2. Загрузи туда файлы:
   - `telegram_bot.py`
   - `bot_runner.py`
   - `requirements.txt`
   - `Procfile`

## Шаг 3: Создание службы на Render

1. На Render.com нажми "New +"
2. Выбери "Web Service"
3. Подключи GitHub репозиторий
4. Настрой:

**Build & Deploy:**
- Runtime: Python
- Build Command: `pip install -r requirements.txt`
- Start Command: `python bot_runner.py`

**Environment Variables:**
- `BOT_TOKEN`: YOUR_BOT_TOKEN
- `ADMIN_CHAT_ID`: YOUR_ADMIN_CHAT_ID

5. Нажми "Create Web Service"

## Шаг 4: Проверка

1. Открой "Logs" на Render.com
2. Дождись сообщения "Hynix Telegram Bot запущен!"
3. Проверь Telegram бота

## Преимущества Render.com:
- ✅ Работает 24/7 (спит только при 15 мин без активности, просыпается быстро)
- ✅ Полностью бесплатный для личных проектов
- ✅ Простой интерфейс
- ✅ Автоматическое развертывание из GitHub
- ✅ Web-интерфейс для логов

## Ограничения бесплатного плана:
- ⏰ Спит 15 минут без активности (просыпается мгновенно)
- 💾 512MB RAM
- 🔄 Могут быть перезапуски каждые 24 часа

## Для бота это идеально, так как:
- Telegram боты не требуют высокой производительности
- Короткое время просыпания не критично
- Автоматический перезапуск при ошибках