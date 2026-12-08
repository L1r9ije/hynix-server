# 🚀 Развертывание на VPS сервере (самый надежный вариант)

## Бесплатные VPS провайдеры:

1. **Oracle Cloud Free Tier** - 2 VPS бесплатно навсегда
2. **Google Cloud Free Tier** - $300 кредит на 90 дней
3. **AWS Free Tier** - 12 месяцев бесплатно
4. **Azure Free Tier** - $200 кредит на первый месяц

## Шаг 1: Создание VPS

Пример для Oracle Cloud:
1. Регистрация на https://www.oracle.com/cloud/free/
2. Создание "Always Free" инстанса
3. Выбор Ubuntu 22.04
4. SSH ключи для доступа

## Шаг 2: Подключение к серверу

```bash
ssh ubuntu@твой-ip-адрес
```

## Шаг 3: Установка Python

```bash
sudo apt update
sudo apt install python3 python3-pip git
```

## Шаг 4: Загрузка файлов

```bash
mkdir hynix-bot
cd hynix-bot
# Загрузи файлы через SCP или создай их прямо на сервере
```

## Шаг 5: Установка зависимостей

```bash
pip3 install -r requirements.txt
```

## Шаг 6: Создание systemd сервиса

```bash
sudo nano /etc/systemd/system/hynix-bot.service
```

Содержимое:
```ini
[Unit]
Description=Hynix Telegram Bot
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/home/ubuntu/hynix-bot
ExecStart=/usr/bin/python3 /home/ubuntu/hynix-bot/bot_runner.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

## Шаг 7: Запуск сервиса

```bash
sudo systemctl enable hynix-bot
sudo systemctl start hynix-bot
sudo systemctl status hynix-bot
```

## Шаг 8: Проверка логов

```bash
sudo journalctl -u hynix-bot -f
```

## Преимущества VPS:
- ✅ Работает 24/7 без ограничений
- ✅ Полный контроль над сервером
- ✅ Бесплатно навсегда (Oracle Cloud)
- ✅ Высокая производительность
- ✅ Автоматический перезапуск через systemd

## Самый простой бесплатный вариант:
**Oracle Cloud Free Tier** - дает 2 VPS навсегда бесплатно