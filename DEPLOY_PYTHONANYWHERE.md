# 🚀 Развертывание на PythonAnywhere (проще чем Heroku)

## Шаг 1: Регистрация

1. Зарегистрируйся на https://www.pythonanywhere.com/
2. Выбери бесплатный план (Beginner account)

## Шаг 2: Создание Web App

1. Перейди в "Web" -> "Add a new web app"
2. Выбери "Flask" (даже если не используем Flask)
3. Выбери Python 3.11
4. Дай имя приложению

## Шаг 3: Загрузка файлов

1. Через интерфейс PythonAnywhere загрузи файлы:
   - `telegram_bot.py`
   - `bot_runner.py`
   - `requirements.txt`

## Шаг 4: Установка зависимостей

В консоли PythonAnywhere:
```bash
pip install -r requirements.txt
```

## Шаг 5: Настройка Task Scheduler

1. Перейди в "Tasks"
2. Создай "Always-on task"
3. Команда: `python bot_runner.py`
4. Интервал: 1 минута

## Шаг 6: Ввод переменных окружения

В настройках веб-приложения добавь:
- `BOT_TOKEN`: YOUR_BOT_TOKEN
- `ADMIN_CHAT_ID`: YOUR_ADMIN_CHAT_ID

## Преимущества PythonAnywhere:
- ✅ Работает 24/7 без сна
- ✅ Бесплатный план для личных проектов
- ✅ Простой интерфейс без командной строки
- ✅ Веб-консоль для управления

## Ограничения бесплатного плана:
- ⏰ Работает 24/7, но может быть медленным
- 💾 512MB RAM
- 🔄 Ограниченный трафик