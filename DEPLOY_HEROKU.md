# 🚀 Развертывание бота на Heroku (бесплатно 24/7)

## Шаг 1: Установка Heroku CLI

1. Скачай и установи Heroku CLI: https://devcenter.heroku.com/articles/heroku-cli
2. Зарегистрируйся на https://signup.heroku.com/
3. Войди в консоли: `heroku login`

## Шаг 2: Подготовка файлов

Создай файл `Procfile` в папке бота:
```
worker: python bot_runner.py
```

Создай файл `runtime.txt`:
```
python-3.11.9
```

## Шаг 3: Создание приложения

```bash
cd path/to/HynixLoader
heroku create hynix-telegram-bot
```

## Шаг 4: Настройка переменных окружения

```bash
heroku config:set BOT_TOKEN=YOUR_BOT_TOKEN
heroku config:set ADMIN_CHAT_ID=YOUR_ADMIN_CHAT_ID
```

## Шаг 5: Загрузка файлов

```bash
git init
git add .
git commit -m "Initial commit"
heroku git:remote -a hynix-telegram-bot
git push heroku master
```

## Шаг 6: Запуск worker

```bash
heroku ps:scale worker=1
```

## Шаг 7: Проверка логов

```bash
heroku logs --tail
```

## Преимущества Heroku:
- ✅ Бесплатный план для личных проектов
- ✅ Работает 24/7
- ✅ Автоматический перезапуск при ошибках
- ✅ Простое развертывание
- ✅ Мониторинг через логи

## Ограничения бесплатного плана:
- ⏰ Спит 30 минут без активности (раз в час просыпается на минуту)
- 💾 512MB RAM
- 🔄 Могут быть перезапуски каждые 24 часа